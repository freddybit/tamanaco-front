/**
 * Empty DTO used on export endpoints that do not accept query parameters,
 * ensuring global ValidationPipe(forbidNonWhitelisted: true) rejects any
 * injected parameter (such as ?playerKey=...).
 */
export class EmptyExportQueryDto {}
