// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolId, PoolIdLibrary} from "@uniswap/v4-core/src/types/PoolId.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {OracleFeeVault} from "../src/OracleFeeVault.sol";
import {Oracle} from "../src/Oracle.sol";

/// Answers StateLibrary's slot0 read like the v4 PoolManager does.
contract MockManager {
    mapping(bytes32 => bytes32) public slots;

    function setTick(PoolId id, int24 tick) external {
        uint160 sp = TickMath.getSqrtPriceAtTick(tick);
        bytes32 slot = keccak256(abi.encodePacked(PoolId.unwrap(id), bytes32(uint256(6))));
        slots[slot] = bytes32(uint256(sp) | (uint256(uint24(tick)) << 160));
    }

    function extsload(bytes32 slot) external view returns (bytes32) {
        return slots[slot];
    }
}

contract MockCoin is ERC20 {
    address public creator;

    constructor(address creator_) ERC20("Coin", "COIN") {
        creator = creator_;
    }
}

contract OracleTest is Test {
    using PoolIdLibrary for PoolKey;

    MockManager pm;
    OracleFeeVault vault;
    Oracle orc;
    MockCoin coin;
    address creator = makeAddr("creator");
    address bot = makeAddr("bot");

    function setUp() public {
        vm.warp(1_700_000_000);
        pm = new MockManager();
        vault = new OracleFeeVault(address(this), makeAddr("treasury"));
        orc = new Oracle(address(this), IPoolManager(address(pm)), payable(address(vault)), IHooks(address(0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC)), 8388608, 200, 100, 5000, 0.0005 ether, 300);
        coin = new MockCoin(creator);
    }

    function _tick(int24 t) internal {
        pm.setTick(orc.keyFor(address(coin)).toId(), t);
    }

    function test_timeWeightedAverage() public {
        _tick(100);
        orc.poke(address(coin));
        vm.warp(block.timestamp + 600);
        _tick(200);
        orc.poke(address(coin));
        vm.warp(block.timestamp + 600);
        _tick(9000); // the pool moved but nobody poked: the average doesn't see it yet

        (int24 t,) = orc.consult(address(coin), 1200);
        assertEq(t, 150);
        (t,) = orc.consult(address(coin), 600);
        assertEq(t, 200);
        (t,) = orc.consult(address(coin), 900); // 300s at 100, 600s at 200
        assertEq(t, 166);
        vm.expectRevert(abi.encodeWithSelector(Oracle.NotEnoughHistory.selector, block.timestamp - 1200));
        orc.consult(address(coin), 1201);
        (int24 s,) = orc.spot(address(coin));
        assertEq(s, 9000);
    }

    function test_negativeTicksRoundDown() public {
        _tick(-101);
        orc.poke(address(coin));
        vm.warp(block.timestamp + 300);
        _tick(-100);
        orc.poke(address(coin));
        vm.warp(block.timestamp + 300);
        (int24 t,) = orc.consult(address(coin), 600); // -100.5 -> -101
        assertEq(t, -101);
    }

    function test_medianIgnoresOneSpike() public {
        int24[5] memory ticks = [int24(100), 110, 50_000, 105, 120];
        for (uint256 i; i < 5; ++i) {
            _tick(ticks[i]);
            orc.poke(address(coin));
            vm.warp(block.timestamp + 300);
        }
        (int24 m,) = orc.median(address(coin), 5);
        assertEq(m, 110);
        (m,) = orc.median(address(coin), 2); // 105 and 120: the lower one
        assertEq(m, 105);
        vm.expectRevert(Oracle.BadWindow.selector);
        orc.median(address(coin), 6);
    }

    function test_pricesInHypePerCoin() public view {
        assertEq(orc.priceAt(0), 1e18);
        // 1.0001^23027 is about 10 coins per HYPE, so a coin is about 0.1 HYPE.
        assertApproxEqRel(orc.priceAt(23_027), 0.1e18, 0.001e18);
        assertApproxEqRel(orc.priceAt(-23_027), 10e18, 0.001e18);
    }

    function test_gapsPoolsAndRewards() public {
        vm.expectRevert(Oracle.NoPool.selector);
        orc.poke(address(coin));
        _tick(0);
        vm.expectRevert(Oracle.NotListed.selector);
        orc.consult(address(coin), 60);

        vm.deal(address(this), 1 ether);
        orc.fund{value: 0.1 ether}(address(coin));
        assertEq(orc.tips(address(coin)), 0.099 ether);
        assertEq(orc.owed(creator), 0.0005 ether);
        assertEq(address(vault).balance, 0.0005 ether);

        vm.prank(bot);
        (, uint256 paid) = orc.poke(address(coin));
        assertEq(paid, 0.0005 ether);
        assertEq(bot.balance, 0.0005 ether);
        vm.prank(bot);
        vm.expectRevert(abi.encodeWithSelector(Oracle.TooSoon.selector, block.timestamp + 300));
        orc.poke(address(coin));
        vm.warp(block.timestamp + 300);
        vm.prank(bot);
        orc.poke(address(coin));
        assertEq(orc.pokedBy(bot), 2);
        assertEq(orc.paidTo(bot), 0.001 ether);
        assertEq(orc.tips(address(coin)), 0.098 ether);
        assertEq(orc.coinCount(), 1);
        assertEq(orc.coins(0, 10)[0], address(coin));

        orc.claim(creator);
        assertEq(creator.balance, 0.0005 ether);
        vm.expectRevert(Oracle.NothingOwed.selector);
        orc.claim(creator);
        assertEq(address(orc).balance, 0.098 ether);
    }

    function test_ringKeepsTheNewestCapSamples() public {
        uint16 cap = orc.CAP();
        for (uint256 i; i < uint256(cap) + 40; ++i) {
            _tick(int24(int256(i)));
            orc.poke(address(coin));
            vm.warp(block.timestamp + 300);
        }
        (, , uint16 count,) = orc.feeds(address(coin));
        assertEq(count, cap);
        Oracle.Sample[] memory last = orc.samples(address(coin), 2);
        assertEq(last[0].tick, int24(int256(uint256(cap) + 39)));
        // 24h fits in 320 samples five minutes apart.
        orc.consult(address(coin), 1 days);
        vm.expectRevert();
        orc.consult(address(coin), uint256(cap) * 300 + 1);
    }

    function test_ownerSettings() public {
        vm.prank(bot);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bot));
        orc.setSettings(0, 0, 0, 300);
        vm.expectRevert(Oracle.InvalidConfig.selector);
        orc.setSettings(501, 0, 0, 300);
        vm.expectRevert(Oracle.InvalidConfig.selector);
        orc.setSettings(0, 0, 0.011 ether, 300);
        vm.expectRevert(Oracle.InvalidConfig.selector);
        orc.setSettings(0, 0, 0, 59);
        vm.expectRevert(Oracle.InvalidConfig.selector);
        orc.setSettings(0, 0, 0, 3601);
        orc.setSettings(0, 10_000, 0, 60);
        assertEq(orc.minGap(), 60);
    }

    /// The average matches a hand-computed time-weighted average for any ticks and gaps.
    function testFuzz_consultMatchesWeightedAverage(int24[6] memory ticks, uint16[6] memory gaps) public {
        int256 sum;
        uint256 total;
        for (uint256 i; i < 6; ++i) {
            int24 t = int24(bound(ticks[i], -400_000, 400_000));
            uint256 g = bound(gaps[i], 300, 5000);
            _tick(t);
            orc.poke(address(coin));
            vm.warp(block.timestamp + g);
            sum += int256(t) * int256(g);
            total += g;
        }
        int256 avg = sum / int256(total);
        if (sum < 0 && sum % int256(total) != 0) avg -= 1;
        (int24 got,) = orc.consult(address(coin), total);
        assertEq(got, int24(avg));
    }
}
