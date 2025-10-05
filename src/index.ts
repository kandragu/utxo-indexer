import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import Fastify from "fastify";
import { AppDataSource } from "./db/data-source";
import { blocksRoute } from "./routes/blocks.route";

const fastify = Fastify({
  logger: true,
}).withTypeProvider<TypeBoxTypeProvider>();

fastify.get("/", async (request, reply) => {
  return { hello: "world" };
});

async function bootstrap() {
  console.log("Bootstrapping...");

  await AppDataSource.initialize(); // TypeORM
  if (!AppDataSource.isInitialized) {
    throw new Error("Failed to initialize database");
  }

  fastify.register(blocksRoute);
}

try {
  await bootstrap();
  await fastify.listen({
    port: 3000,
    host: "0.0.0.0",
  });
} catch (err) {
  fastify.log.error(err);
  await AppDataSource.destroy();
  process.exit(1);
}
