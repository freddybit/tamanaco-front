"""
Workflow de SQA Estático + Dinámico en Paralelo (Equipo 4) — tamanaco-front.
Ejecuta análisis estático (tsc, build, seguridad) y pruebas dinámicas (Vitest +
E2E navegador opcional), devolviendo un reporte consolidado con JSON Schema.

Args esperados (opcionales):
  - spec_path: ruta relativa al spec.md con criterios Given/When/Then
  - base_branch: rama base para inspección de diff (default: "dev")
  - run_browser_e2e: booleano indicando si ejecutar pruebas UI E2E (default: False)
"""
import json

spec_path = args.get("spec_path", "docs/PROJECT_CONTEXT.md")
base_branch = args.get("base_branch", "dev")
run_browser_e2e = bool(args.get("run_browser_e2e", False))

SQA_SCHEMA = {
    "type": "object",
    "properties": {
        "track": {"type": "string", "enum": ["static", "dynamic"]},
        "status": {"type": "string", "enum": ["PASS", "FAIL"]},
        "passed_checks": {"type": "array", "items": {"type": "string"}},
        "defects": {"type": "array", "items": {"type": "string"}},
        "warnings": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["track", "status", "passed_checks", "defects", "warnings"],
}

static_prompt = (
    f"SQA Estático — Auditoría automatizada y de seguridad en tamanaco-front.\n"
    f"NO modifiques código de producción.\n"
    f"1. Ejecuta desde la raíz: `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`.\n"
    f"2. Ejecuta build de verificación (`npx ng build --configuration development`) y revisa warnings anyComponentStyle/NG8xxx.\n"
    f"3. Revisa `git diff {base_branch}..HEAD` buscando secretos hardcodeados, tokens, XSS (innerHTML/bypassSecurityTrust*), "
    f"o imports de servidor en código de navegador.\n"
    f"4. Devuelve JSON estricto con track='static', status='PASS' solo si defects está vacío."
)

browser_clause = (
    "Incluye validación UI E2E de flujos críticos en navegador si el servidor local puede levantarse."
    if run_browser_e2e
    else "Omite pruebas E2E de navegador en esta corrida (enfócate en tests unitarios Vitest)."
)

dynamic_prompt = (
    f"SQA Dinámico — Pruebas Unitarias Vitest y UI E2E opcional en tamanaco-front.\n"
    f"1. Lee {spec_path} para mapear los criterios Given/When/Then.\n"
    f"2. Ejecuta las pruebas unitarias con `npx ng test --watch=false` (verificando 0 regresiones respecto a docs/PROJECT_CONTEXT.md).\n"
    f"3. {browser_clause}\n"
    f"4. Devuelve JSON estricto con track='dynamic', status='PASS' solo si defects está vacío."
)

phase("Parallel SQA (Static + Dynamic)")


async def run_sqa(scope):
    tracks = [
        {"role": "SQA Static Auditor", "prompt": static_prompt, "model": "pro"},
        {"role": "SQA Dynamic Runner", "prompt": dynamic_prompt, "model": "flash"},
    ]
    results = await parallel(
        tracks,
        lambda t: agent(
            t["prompt"],
            schema=SQA_SCHEMA,
            role=t["role"],
            model=t["model"],
        ),
    )
    log("Tokens consumidos en SQA:", tokens_used(scope)["total_tokens"])
    return results


results = await with_budget(
    run_sqa,
    max_tokens=4_000_000,
    max_agents=2,
    max_seconds=480,
)

overall_pass = all(r["status"] == "PASS" for r in results)
summary = {
    "overall_status": "PASS" if overall_pass else "FAIL",
    "tracks": results,
}
log("Veredicto global de SQA:", summary["overall_status"])
print(json.dumps(summary, indent=2, ensure_ascii=False))
