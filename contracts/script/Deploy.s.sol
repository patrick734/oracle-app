// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {OracleFeeVault} from "../src/OracleFeeVault.sol";
import {Oracle} from "../src/Oracle.sol";

/**
 * Deploys Oracle on Elysium mainnet: the fee vault and the price feed contract, pointed at Montra's pools (Uniswap v4
 * PoolManager, Montra's hook, its dynamic fee and tick spacing). Funding tips pays FEE_BPS (1%), CREATOR_SHARE_BPS
 * (half) of it to the coin's creator. Each poke pays REWARD (0.0005 HYPE) from tips; pokes are MIN_GAP (300 s) apart.
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (OracleFeeVault vault, Oracle oracle) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new OracleFeeVault(owner, treasury);
        oracle = new Oracle(
            owner,
            IPoolManager(vm.envOr("POOL_MANAGER", address(0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1))),
            payable(address(vault)),
            IHooks(vm.envOr("MONTRA_HOOK", address(0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC))),
            uint24(vm.envOr("POOL_FEE", uint256(8388608))),
            int24(int256(vm.envOr("TICK_SPACING", uint256(200)))),
            uint16(vm.envOr("FEE_BPS", uint256(100))),
            uint16(vm.envOr("CREATOR_SHARE_BPS", uint256(5000))),
            vm.envOr("REWARD", uint256(0.0005 ether)),
            vm.envOr("MIN_GAP", uint256(300))
        );
        vm.stopBroadcast();
        console2.log("OracleFeeVault:", address(vault));
        console2.log("Oracle:        ", address(oracle));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
