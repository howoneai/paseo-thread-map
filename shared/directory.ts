import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
export const directory = defineRpc({
  name: "directory.read",
  input: z.object({ agentId: z.string().min(1) }),
  output: z.array(
    z.object({
      seq: z.number().optional(),
      epoch: z.string().optional(),
      id: z.number(),
      title: z.string(),
      answers: z.array(z.string()),
      files: z.array(z.tuple([z.string(), z.string()])),
    })
  ),
});
