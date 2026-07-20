// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title TILE Vault — simple ETH vault for GIWA Sepolia demos
/// @notice Users deposit/withdraw ETH; strategyId is for UI tagging only.
contract TileVault {
    mapping(address => uint256) public balances;
    mapping(address => uint8) public strategies; // 0 none, 1 core, 2 growth, 3 edge, 4 boost, 5 lend
    uint256 public totalDeposits;

    event Deposited(address indexed user, uint256 amount, uint8 strategyId, uint256 timestamp);
    event Withdrawn(address indexed user, uint256 amount, uint256 timestamp);
    event StrategySet(address indexed user, uint8 strategyId);

    function deposit(uint8 strategyId) external payable {
        require(msg.value > 0, "zero");
        require(strategyId <= 5, "bad strategy");
        balances[msg.sender] += msg.value;
        totalDeposits += msg.value;
        if (strategyId > 0) {
            strategies[msg.sender] = strategyId;
            emit StrategySet(msg.sender, strategyId);
        }
        emit Deposited(msg.sender, msg.value, strategyId, block.timestamp);
    }

    function withdraw(uint256 amount) external {
        require(amount > 0, "zero");
        require(balances[msg.sender] >= amount, "insufficient");
        balances[msg.sender] -= amount;
        totalDeposits -= amount;
        if (balances[msg.sender] == 0) {
            strategies[msg.sender] = 0;
        }
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "xfer");
        emit Withdrawn(msg.sender, amount, block.timestamp);
    }

    function withdrawAll() external {
        uint256 amount = balances[msg.sender];
        require(amount > 0, "empty");
        balances[msg.sender] = 0;
        totalDeposits -= amount;
        strategies[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "xfer");
        emit Withdrawn(msg.sender, amount, block.timestamp);
    }

    function balanceOf(address user) external view returns (uint256) {
        return balances[user];
    }

    receive() external payable {
        balances[msg.sender] += msg.value;
        totalDeposits += msg.value;
        emit Deposited(msg.sender, msg.value, 0, block.timestamp);
    }
}
