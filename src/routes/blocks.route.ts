import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { BlockSchema, type BlockBody } from "../schema/block.schema.js";
import { validateAndIngestBlock } from "../service/blocks.service.js";
import { balanceOf, rollbackToHeight } from "../service/utxo.js";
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

  fastify.get(
    "/balance/:address",
    {
      schema: {
        params: {
          type: "object",
          properties: {
            address: { type: "string" },
          },
          required: ["address"],
        },
        response: {
          200: {
            type: "object",
            properties: {
              address: { type: "string" },
              balance: { type: "string" },
            },
          },
          500: {
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (req, reply) => {
      try {
        const { address } = req.params as { address: string };
        const balance = await balanceOf(address);

        return reply.code(200).send({
          address,
          balance: balance.toString(),
        });
      } catch (e: any) {
        return reply.code(500).send({ error: e?.message ?? "internal error" });
      }
    }
  );

  fastify.post(
    "/rollback",
    {
      schema: {
        querystring: {
          type: "object",
          properties: {
            height: { type: "number", minimum: 1 },
          },
          required: ["height"],
        },
        response: {
          200: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              message: { type: "string" },
              rollbackToHeight: { type: "number" },
            },
          },
          400: {
            type: "object",
            properties: { error: { type: "string" } },
          },
          500: {
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (req, reply) => {
      try {
        const { height } = req.query as { height: number };

        if (!height || height < 1) {
          return reply.code(400).send({
            error: "Height must be a positive number",
          });
        }

        await rollbackToHeight(height);

        return reply.code(200).send({
          success: true,
          message: `Successfully rolled back to height ${height}`,
          rollbackToHeight: height,
        });
      } catch (e: any) {
        return reply.code(500).send({ error: e?.message ?? "internal error" });
      }
    }
  );
};
