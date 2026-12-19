import type { ApiError } from "#src/api/api-error";
import type { FieldErrors, FieldName } from "./reference-form-values";

interface ValidationIssue {
  path: unknown[];
  message: string;
}

const FIELD_BY_SERVER_NAME: Record<string, FieldName> = {
  isbn: "isbn",
  title: "title",
  author: "author",
  publisher: "publisher",
  year: "year",
  retailPriceCents: "retailPrice",
  copies: "copies",
};

function isValidationIssue(candidate: unknown): candidate is ValidationIssue {
  return (
    typeof candidate === "object" &&
    candidate !== null &&
    "path" in candidate &&
    Array.isArray(candidate.path) &&
    "message" in candidate &&
    typeof candidate.message === "string"
  );
}

function validationErrors(details: Record<string, unknown>): FieldErrors {
  const issues = Array.isArray(details.issues) ? details.issues.filter(isValidationIssue) : [];
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const serverName = issue.path[0];
    const field = typeof serverName === "string" ? FIELD_BY_SERVER_NAME[serverName] : undefined;
    if (field !== undefined && errors[field] === undefined) {
      errors[field] = issue.message;
    }
  }
  return errors;
}

export function fieldErrorsFrom(error: ApiError): FieldErrors {
  switch (error.code) {
    case "ISBN_TAKEN":
      return { isbn: error.message };
    case "COPIES_BELOW_COMMITTED":
      return { copies: error.message };
    case "VALIDATION_ERROR":
      return validationErrors(error.details);
    default:
      return {};
  }
}
