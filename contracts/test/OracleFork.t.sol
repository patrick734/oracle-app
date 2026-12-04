// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolSwapTest} from "@uniswap/v4-core/src/test/PoolSwapTest.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {OracleFeeVault} from "../src/OracleFeeVault.sol";
import {Oracle} from "../src/Oracle.sol";

/// Feeds $ROOM's real Montra pool on a fork of Elysium, with a real buy in between. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract OracleFork -vv
contract OracleForkTest is Test {
    address constant ROOM = 0x431387f7f22370553B15cC561cD325CFd0b70ac1;
    address constant ROOM_CREATOR = 0xB08Abe37b9Dd68cc6916061f05b8e75C4c5B5f31;
    IPoolManager constant PM = IPoolManager(0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1);
    IHooks constant HOOK = IHooks(0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC);

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_roomFeed() public {
        OracleFeeVault vault = new OracleFeeVault(address(this), makeAddr("treasury"));
        Oracle orc = new Oracle(address(this), PM, payable(address(vault)), HOOK, 8388608, 200, 100, 5000, 0.0005 ether, 300);
        vm.deal(address(this), 10 ether);
        orc.fund{value: 1 ether}(ROOM);
        assertEq(orc.owed(ROOM_CREATOR), 0.005 ether);

        (int24 t0, uint256 p0) = orc.spot(ROOM);
        console2.log("$ROOM spot tick", t0);
        console2.log("HYPE per 1M $ROOM (1e18)", p0 * 1_000_000);
        assertGt(p0, 0);

        address bot = makeAddr("bot");
        vm.prank(bot);
        orc.poke(ROOM);
        vm.warp(block.timestamp + 1 hours);
        vm.roll(block.number + 1);

        // A real 2 HYPE buy through the pool moves the price up.
        PoolSwapTest router = new PoolSwapTest(PM);
        router.swap{value: 2 ether}(
            orc.keyFor(ROOM),
            SwapParams({zeroForOne: true, amountSpecified: -2 ether, sqrtPriceLimitX96: TickMath.MIN_SQRT_PRICE + 1}),
            PoolSwapTest.TestSettings({takeClaims: false, settleUsingBurn: false}),
            ""
        );
        (int24 t1, uint256 p1) = orc.spot(ROOM);
        console2.log("after the buy, HYPE per 1M $ROOM (1e18)", p1 * 1_000_000);
        assertGt(p1, p0);

        vm.prank(bot);
        orc.poke(ROOM);
        vm.warp(block.timestamp + 1 hours);

        // Two hours: one at the old price, one at the new.
        (int24 avg, uint256 pa) = orc.consult(ROOM, 2 hours);
        int256 expect = (int256(t0) + int256(t1)) / 2;
        assertApproxEqAbs(int256(avg), expect, 1);
        assertGt(pa, p0);
        assertLt(pa, p1);
        (int24 last,) = orc.consult(ROOM, 1 hours);
        assertEq(last, t1);

        assertEq(orc.paidTo(bot), 0.001 ether);
        orc.claim(ROOM_CREATOR);
        assertEq(address(vault).balance, 0.005 ether);
    }
}
