import { z } from "zod";
import { convertRequestSchema, convertResponseSchema, type ComponentSchemas } from "#src/shared/http/openapi/convert-schema";

function keysDeep(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...keysDeep(child)]);
}

const referenceSchema = z.object({ title: z.string() }).meta({ id: "Reference" });

describe("convertRequestSchema", () => {
  it("describes a field with a transform as the client sends it", () => {
    const schema = z.object({ isbn: z.string().transform((raw) => raw.length) });

    expect(convertRequestSchema(schema)).toEqual({
      type: "object",
      properties: { isbn: { type: "string" } },
      required: ["isbn"],
    });
  });

  it("drops the safe integer bounds of z.int()", () => {
    expect(convertRequestSchema(z.int())).toEqual({ type: "integer" });
  });

  it("keeps the format of an iso datetime and drops its pattern", () => {
    expect(convertRequestSchema(z.iso.datetime())).toEqual({ type: "string", format: "date-time" });
  });

  it("keeps format email on a field piped into z.email()", () => {
    const schema = z.object({ email: z.string().trim().pipe(z.email()).meta({ format: "email" }) });

    expect(convertRequestSchema(schema).properties).toEqual({ email: { type: "string", format: "email" } });
  });

  it("inlines a schema with an id instead of pointing to $defs", () => {
    const converted = convertRequestSchema(z.object({ reference: referenceSchema }));

    expect(converted.properties).toEqual({
      reference: { type: "object", properties: { title: { type: "string" } }, required: ["title"] },
    });
    expect(keysDeep(converted)).not.toContain("$ref");
  });
});

describe("convertResponseSchema", () => {
  it("puts a schema with an id once in the components and points to it from every use", () => {
    const components: ComponentSchemas = {};
    const schema = z.object({ main: referenceSchema, related: z.array(referenceSchema) });

    const converted = convertResponseSchema(schema, components);

    expect(Object.keys(components)).toEqual(["Reference"]);
    expect(converted.properties).toEqual({
      main: { $ref: "#/components/schemas/Reference" },
      related: { type: "array", items: { $ref: "#/components/schemas/Reference" } },
    });
  });

  it("answers a root schema with an id as a reference", () => {
    const components: ComponentSchemas = {};

    expect(convertResponseSchema(referenceSchema, components)).toEqual({ $ref: "#/components/schemas/Reference" });
    expect(components.Reference).toEqual({
      type: "object",
      properties: { title: { type: "string" } },
      required: ["title"],
      additionalProperties: false,
    });
  });

  it("leaves no $defs, $schema, $id or shared definition anywhere", () => {
    const components: ComponentSchemas = {};
    const pairSchema = z.object({ left: referenceSchema, right: referenceSchema }).meta({ id: "ReferencePair" });

    const converted = convertResponseSchema(z.object({ pair: pairSchema, at: z.iso.datetime() }), components);
    const keys = keysDeep({ converted, components });

    expect(keys).not.toContain("$defs");
    expect(keys).not.toContain("$schema");
    expect(keys).not.toContain("$id");
    expect(JSON.stringify({ converted, components })).not.toMatch(/__shared|__schema/);
    expect(Object.keys(components)).toEqual(["ReferencePair", "Reference"]);
  });
});
