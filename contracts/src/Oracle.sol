// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {StateLibrary} from "@uniswap/v4-core/src/libraries/StateLibrary.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {FullMath} from "@uniswap/v4-core/src/libraries/FullMath.sol";

/// @notice Montra coins expose the wallet that launched them.
interface ICreatorToken {
    function creator() external view returns (address);
}

/**
 * @title Oracle
 * @notice Time-averaged prices for coins launched on Montra (Uniswap v4 pools of native HYPE against the coin). Anyone
 *         can `poke` a coin to record its pool's current tick, at most once per `minGap`; the contract keeps the last
 *         CAP samples per coin. `consult(coin, window)` returns the average tick and price over the last `window`
 *         seconds, `median(coin, n)` the median of the last `n` samples.
 *
 *         Each sample's tick counts until the next sample, so pushing the price for one block moves an average by at
 *         most one sample's share of the window. Prices are HYPE per whole coin, scaled by 1e18.
 *
 *         Anyone can `fund` a coin with HYPE tips; each poke of that coin pays the poker `reward` from them, so bots
 *         keep popular feeds fresh. Funding pays `feeBps` up front: `creatorShareBps` of it to the coin's creator, the
 *         rest to the fee vault. The owner can change only the fee, that share, the reward and the gap, within bounds.
 */
contract Oracle is Ownable2Step, ReentrancyGuard {
    using StateLibrary for IPoolManager;
    using PoolIdLibrary for PoolKey;

    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 500;
    uint256 public constant MAX_REWARD = 0.01 ether;
    uint256 public constant MIN_GAP = 1 minutes;
    uint256 public constant MAX_GAP = 1 hours;
    /// @notice Samples kept per coin: at a 5-minute gap, a little over 26 hours.
    uint16 public constant CAP = 320;
    uint256 public constant MAX_MEDIAN = 31;

    struct Sample {
        uint40 time;
        int24 tick;
        int64 cumulative; // sum of tick x seconds since the coin's first sample
    }

    struct Feed {
        bool listed;
        uint16 next; // where the next sample goes
        uint16 count; // samples kept, up to CAP
        uint40 last; // time of the newest sample
    }

    IPoolManager public immutable poolManager;
    address payable public immutable feeVault;
    IHooks public immutable hooks;
    uint24 public immutable poolFee;
    int24 public immutable tickSpacing;

    uint16 public feeBps;
    uint16 public creatorShareBps;
    uint256 public reward;
    uint256 public minGap;

    mapping(address coin => Feed) public feeds;
    mapping(address coin => Sample[CAP]) private _samples;
    mapping(address coin => uint256) public tips;
    address[] private _coins;

    mapping(address wallet => uint256) public pokedBy;
    mapping(address wallet => uint256) public paidTo;
    mapping(address wallet => uint256) public owed;
    mapping(address wallet => uint256) public earned;

    event Poked(address indexed coin, address indexed by, int24 tick, uint256 reward);
    event Funded(address indexed coin, address indexed by, uint256 amount, uint256 fee);
    event Claimed(address indexed wallet, uint256 amount);
    event SettingsSet(uint16 feeBps, uint16 creatorShareBps, uint256 reward, uint256 minGap);

    error InvalidConfig();
    error NoPool();
    error TooSoon(uint256 next);
    error NotListed();
    error NotEnoughHistory(uint256 oldest);
    error BadWindow();
    error BadAmount();
    error NothingOwed();
    error TransferFailed();

    constructor(
        address owner_,
        IPoolManager poolManager_,
        address payable feeVault_,
        IHooks hooks_,
        uint24 poolFee_,
        int24 tickSpacing_,
        uint16 feeBps_,
        uint16 creatorShareBps_,
        uint256 reward_,
        uint256 minGap_
    ) Ownable(owner_) {
        if (address(poolManager_) == address(0) || feeVault_ == address(0) || tickSpacing_ <= 0) revert InvalidConfig();
        poolManager = poolManager_;
        feeVault = feeVault_;
        hooks = hooks_;
        poolFee = poolFee_;
        tickSpacing = tickSpacing_;
        _set(feeBps_, creatorShareBps_, reward_, minGap_);
    }

    // ------------------------------------------------------------------ feeds

    /// @notice Records `coin`'s current pool tick. Pays `reward` from the coin's tips, if there are enough.
    function poke(address coin) external nonReentrant returns (int24 tick, uint256 paid) {
        tick = _poolTick(coin);
        Feed storage f = feeds[coin];
        Sample[CAP] storage s = _samples[coin];
        int64 cumulative;
        if (!f.listed) {
            f.listed = true;
            _coins.push(coin);
        } else {
            if (block.timestamp < uint256(f.last) + minGap) revert TooSoon(uint256(f.last) + minGap);
            Sample storage prev = s[(f.next + CAP - 1) % CAP];
            cumulative = prev.cumulative + int64(prev.tick) * int64(uint64(block.timestamp - prev.time));
        }
        s[f.next] = Sample({time: uint40(block.timestamp), tick: tick, cumulative: cumulative});
        f.next = (f.next + 1) % CAP;
        if (f.count < CAP) f.count += 1;
        f.last = uint40(block.timestamp);
        pokedBy[msg.sender] += 1;

        uint256 r = reward;
        if (r != 0 && tips[coin] >= r) {
            tips[coin] -= r;
            paidTo[msg.sender] += r;
            paid = r;
        }
        emit Poked(coin, msg.sender, tick, paid);
        if (paid != 0) _sendHype(msg.sender, paid);
    }

    /// @notice Adds HYPE tips for poking `coin`. The fee is taken now; the rest pays pokers `reward` at a time.
    function fund(address coin) external payable nonReentrant {
        if (msg.value == 0) revert BadAmount();
        _poolTick(coin); // only coins with a Montra pool
        uint256 fee = (msg.value * feeBps) / BPS;
        tips[coin] += msg.value - fee;
        emit Funded(coin, msg.sender, msg.value - fee, fee);
        if (fee != 0) {
            address creator = _creatorOf(coin);
            uint256 cut;
            if (creator != address(0)) {
                cut = (fee * creatorShareBps) / BPS;
                owed[creator] += cut;
                earned[creator] += cut;
            }
            if (fee - cut != 0) _sendHype(feeVault, fee - cut);
        }
    }

    /// @notice Sends a coin creator its share of the fees. Anyone can call it; the HYPE only goes to `wallet`.
    function claim(address wallet) external nonReentrant returns (uint256 amount) {
        amount = owed[wallet];
        if (amount == 0) revert NothingOwed();
        owed[wallet] = 0;
        emit Claimed(wallet, amount);
        _sendHype(wallet, amount);
    }

    // ------------------------------------------------------------------ reads

    /**
     * @notice The average tick and price of `coin` over the last `window` seconds. Reverts with NotEnoughHistory if
     *         the oldest sample kept is newer than that. The tick is rounded toward negative infinity.
     */
    function consult(address coin, uint256 window) external view returns (int24 tick, uint256 priceE18) {
        Feed storage f = feeds[coin];
        if (!f.listed) revert NotListed();
        if (window == 0 || window > block.timestamp) revert BadWindow();
        Sample[CAP] storage s = _samples[coin];
        uint256 start = f.count < CAP ? 0 : f.next;
        uint256 target = block.timestamp - window;
        if (s[start].time > target) revert NotEnoughHistory(s[start].time);

        // The newest sample with time <= target (binary search over the ring, oldest first).
        uint256 lo;
        uint256 hi = f.count - 1;
        while (lo < hi) {
            uint256 mid = (lo + hi + 1) / 2;
            if (s[(start + mid) % CAP].time <= target) lo = mid;
            else hi = mid - 1;
        }
        Sample storage at = s[(start + lo) % CAP];
        Sample storage newest = s[(f.next + CAP - 1) % CAP];
        int256 then = int256(at.cumulative) + int256(at.tick) * int256(target - at.time);
        int256 nowCum = int256(newest.cumulative) + int256(newest.tick) * int256(block.timestamp - newest.time);
        int256 diff = nowCum - then;
        int256 avg = diff / int256(window);
        if (diff < 0 && diff % int256(window) != 0) avg -= 1;
        tick = int24(avg);
        priceE18 = priceAt(tick);
    }

    /// @notice The median tick and price of `coin`'s last `n` samples (1 to 31). For an even `n`, the lower middle.
    function median(address coin, uint256 n) external view returns (int24 tick, uint256 priceE18) {
        Feed storage f = feeds[coin];
        if (!f.listed) revert NotListed();
        if (n == 0 || n > MAX_MEDIAN || n > f.count) revert BadWindow();
        Sample[CAP] storage s = _samples[coin];
        int24[] memory t = new int24[](n);
        for (uint256 i; i < n; ++i) {
            int24 v = s[(f.next + CAP - 1 - i) % CAP].tick;
            uint256 j = i;
            while (j > 0 && t[j - 1] > v) {
                t[j] = t[j - 1];
                --j;
            }
            t[j] = v;
        }
        tick = t[(n - 1) / 2];
        priceE18 = priceAt(tick);
    }

    /// @notice `coin`'s pool tick and price right now. Easy to move within one block: prefer `consult` or `median`.
    function spot(address coin) external view returns (int24 tick, uint256 priceE18) {
        tick = _poolTick(coin);
        priceE18 = priceAt(tick);
    }

    /// @notice HYPE per whole coin at `tick`, scaled by 1e18. The pool's tick is coin per HYPE, so this inverts it.
    function priceAt(int24 tick) public pure returns (uint256) {
        uint256 sp = TickMath.getSqrtPriceAtTick(-tick);
        return FullMath.mulDiv(FullMath.mulDiv(sp, sp, 1 << 96), 1e18, 1 << 96);
    }

    /// @notice The last `n` samples of `coin`, newest first.
    function samples(address coin, uint256 n) external view returns (Sample[] memory out) {
        Feed storage f = feeds[coin];
        if (n > f.count) n = f.count;
        out = new Sample[](n);
        for (uint256 i; i < n; ++i) out[i] = _samples[coin][(f.next + CAP - 1 - i) % CAP];
    }

    /// @notice When `coin` can next be poked (0 if it never has been).
    function nextPoke(address coin) external view returns (uint256) {
        Feed storage f = feeds[coin];
        return f.listed ? uint256(f.last) + minGap : 0;
    }

    function coinCount() external view returns (uint256) {
        return _coins.length;
    }

    /// @notice Coins with a feed, in the order they were first poked.
    function coins(uint256 start, uint256 n) external view returns (address[] memory out) {
        uint256 len = _coins.length;
        if (start >= len) return new address[](0);
        if (n > len - start) n = len - start;
        out = new address[](n);
        for (uint256 i; i < n; ++i) out[i] = _coins[start + i];
    }

    function keyFor(address coin) public view returns (PoolKey memory) {
        return PoolKey({currency0: Currency.wrap(address(0)), currency1: Currency.wrap(coin), fee: poolFee, tickSpacing: tickSpacing, hooks: hooks});
    }

    // ------------------------------------------------------------------ owner

    /// @notice Changes the fee on tips, the creator's share of it, the poke reward and the gap between pokes.
    function setSettings(uint16 feeBps_, uint16 creatorShareBps_, uint256 reward_, uint256 minGap_) external onlyOwner {
        _set(feeBps_, creatorShareBps_, reward_, minGap_);
    }

    // --------------------------------------------------------------- internal

    function _set(uint16 feeBps_, uint16 creatorShareBps_, uint256 reward_, uint256 minGap_) private {
        if (feeBps_ > MAX_FEE_BPS || creatorShareBps_ > BPS || reward_ > MAX_REWARD || minGap_ < MIN_GAP || minGap_ > MAX_GAP) revert InvalidConfig();
        feeBps = feeBps_;
        creatorShareBps = creatorShareBps_;
        reward = reward_;
        minGap = minGap_;
        emit SettingsSet(feeBps_, creatorShareBps_, reward_, minGap_);
    }

    function _poolTick(address coin) private view returns (int24 tick) {
        if (coin.code.length == 0) revert NoPool();
        PoolId id = keyFor(coin).toId();
        uint160 sqrtPriceX96;
        (sqrtPriceX96, tick,,) = poolManager.getSlot0(id);
        if (sqrtPriceX96 == 0) revert NoPool();
    }

    function _creatorOf(address coin) private view returns (address) {
        try ICreatorToken(coin).creator() returns (address c) {
            return c;
        } catch {
            return address(0);
        }
    }

    function _sendHype(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
