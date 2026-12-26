/** Ajv standalone functions compiled from the vendored normative schemas. */
export interface SchemaError {instancePath:string;schemaPath:string;message?:string;params:Record<string,unknown>}
export interface SchemaValidator {(value:unknown):boolean;errors?:SchemaError[]|null}
export const validateFormat:SchemaValidator;
export const validateResolver:SchemaValidator;
