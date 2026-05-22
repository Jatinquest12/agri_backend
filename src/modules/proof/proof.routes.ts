import { Router } from "express";
import { store } from "../../data/store";
import { requireAuth } from "../../middleware/auth.middleware";
import { proofService } from "./proof.service";

export const proofRouter = Router();
const paramAsString = (v: string | string[]): string =>
  Array.isArray(v) ? v[0] : v;

proofRouter.post("/create", requireAuth, (req, res) => {
  try {
    const farm_id = String(req.body?.farm_id ?? "");
    if (!farm_id) {
      return res.status(400).json({ message: "farm_id required" });
    }
    const record = proofService.create(farm_id);
    return res.status(201).json({ proof: record });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

proofRouter.post("/verify", async (req, res) => {
  try {
    const result = await proofService.verify({
      farm_id: req.body?.farm_id ? String(req.body.farm_id) : undefined,
      proof_id: req.body?.proof_id ? String(req.body.proof_id) : undefined,
      hash: req.body?.hash ? String(req.body.hash) : undefined,
    });
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

proofRouter.get("/verify", async (req, res) => {
  try {
    const result = await proofService.verify({
      farm_id: req.query.farm_id ? String(req.query.farm_id) : undefined,
      proof_id: req.query.proof_id ? String(req.query.proof_id) : undefined,
      hash: req.query.hash ? String(req.query.hash) : undefined,
    });
    return res.json(result);
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

proofRouter.post("/documents", requireAuth, (req, res) => {
  try {
    const farm_id = String(req.body?.farm_id ?? "");
    if (!farm_id) {
      return res.status(400).json({ message: "farm_id required" });
    }
    const record = proofService.create(farm_id);
    return res.status(201).json({ document: record.document, proof: record });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

proofRouter.post("/documents/:hash/anchor", requireAuth, async (req, res) => {
  try {
    const result = await proofService.anchor(paramAsString(req.params.hash));
    return res.json({
      document: result.record.document,
      proof: result.record,
      blockchain: result.blockchain,
    });
  } catch (error) {
    return res.status(400).json({ message: (error as Error).message });
  }
});

proofRouter.get("/documents/:hash", (req, res) => {
  try {
    const hash = paramAsString(req.params.hash);
    const document = proofService.getByHash(hash);
    const proof = [...store.unifiedProofsById.values()].find(
      (r) => r.content_hash === hash,
    );
    return res.json({ document, proof });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});

proofRouter.get("/:id", async (req, res) => {
  try {
    const record = await proofService.getByIdAsync(paramAsString(req.params.id));
    return res.json({ proof: record });
  } catch (error) {
    return res.status(404).json({ message: (error as Error).message });
  }
});
