import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { BlockSchema, type BlockBody } from "../schema/block.schema.js";
import { validateAndIngestBlock } from "../service/blocks.service.js";
import { AppDataSource } from "../db/data-source.js";

export const blocksRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post(
    "/blocks",
    {
      schema: {
        body: BlockSchema,
        response: {
          200: fastify.getSchema("BlockIngestResponse") ?? {
            type: "object",
            properties: {
              ok: { type: "boolean" },
              height: { type: "number" },
              id: { type: "string" },
            },
          },
          400: {
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (req, reply) => {
      try {
        const result = await validateAndIngestBlock(
          AppDataSource,
          req.body as BlockBody
        );
        return reply.code(200).send(result);
        // return reply.code(200).send({ ok: true, height: 1, id: "1" });
      } catch (e: any) {
        const code = e?.statusCode === 400 ? 400 : 500;
        return reply.code(code).send({ error: e?.message ?? "internal error" });
      }
    }
  );
};
