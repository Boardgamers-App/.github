import { Elysia, t } from "elysia";
import { prisma } from "@funkeys/database";
import argon2 from "argon2";

const app = new Elysia()
  .get("/", () => "UB Funkeys Web Server")
  .get("/manifest.xml", () => {
    // Serve static XML config or manifest
    return new Response(
        `<manifest><version>1.0</version></manifest>`,
        { headers: { "Content-Type": "application/xml" } }
    );
  })
  .post(
    "/api/register",
    async ({ body, set }) => {
      const { username, password } = body;
      console.log("Registering user:", username);

      try {
        const hashedPassword = await argon2.hash(password);
        console.log("Hashed password");

        const user = await prisma.user.create({
          data: {
            username,
            password_hash: hashedPassword,
          },
        });
        console.log("User created:", user.id);

        return { success: true, userId: user.id };
      } catch (error: any) {
        console.error("Error creating user:", error);
        if (error.code === 'P2002') { // Prisma unique constraint violation
            set.status = 409;
            return { success: false, error: "Username already exists" };
        }
        set.status = 500;
        return { success: false, error: "Internal Server Error", details: error.message };
      }
    },
    {
      body: t.Object({
        username: t.String(),
        password: t.String(),
      }),
    }
  )
  .listen(3000);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);
