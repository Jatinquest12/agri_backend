import {
  evaluateFabricTransaction,
  fabricGatewayEnabled,
} from "../../integrations/fabric-gateway";

export type ContractHealthResult = {
  ok: boolean;
  message?: string;
  error?: string;
};

export type BlockchainStatusPayload = {
  fabricEnabled: boolean;
  channel?: string;
  chaincode?: string;
  aggregated?: boolean;
  gatewayError?: string;
  contracts?: {
    farmRegistry: ContractHealthResult;
    dataAnchor: ContractHealthResult;
    proofStore: ContractHealthResult;
  };
};

export async function getBlockchainStatus(): Promise<BlockchainStatusPayload> {
  if (!fabricGatewayEnabled()) {
    return {
      fabricEnabled: false,
      channel: process.env.FABRIC_CHANNEL,
      chaincode: process.env.FABRIC_CHAINCODE,
      aggregated:
        String(process.env.FABRIC_AGGREGATED).toLowerCase() === "true",
    };
  }

  const base = {
    fabricEnabled: true,
    channel: process.env.FABRIC_CHANNEL ?? "mychannel",
    chaincode: process.env.FABRIC_CHAINCODE ?? "agrimvp",
    aggregated: String(process.env.FABRIC_AGGREGATED).toLowerCase() === "true",
  };

  const health = async (
    kind: "farmRegistry" | "dataAnchor" | "proofStore",
  ): Promise<ContractHealthResult> => {
    try {
      const message = await evaluateFabricTransaction(kind, "Health");
      return { ok: true, message: message.trim() };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  };

  try {
    const [farmRegistry, dataAnchor, proofStore] = await Promise.all([
      health("farmRegistry"),
      health("dataAnchor"),
      health("proofStore"),
    ]);

    return {
      ...base,
      contracts: { farmRegistry, dataAnchor, proofStore },
    };
  } catch (e) {
    return {
      ...base,
      gatewayError: (e as Error).message,
    };
  }
}
