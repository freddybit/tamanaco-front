"""
Workflow de Verificación Paralela Solo-Lectura (Equipo 3b) — tamanaco-front.
Lanza en paralelo frontend-architecture y frontend-contracts-ui usando
run_workflow, valida sus veredictos contra JSON Schema y acota costo con
with_budget.

Args esperados (opcionales):
  - spec_path: ruta relativa al spec.md (ej. "docs/specs/SPEC-001-.../spec.md")
  - design_path: ruta relativa al design.md (ej. "docs/specs/SPEC-001-.../design.md")
  - base_branch: rama base para git diff (default: "dev")
"""
import json

spec_path = args.get("spec_path", "docs/PROJECT_CONTEXT.md")
design_path = args.get("design_path", "docs/PROJECT_CONTEXT.md")
base_branch = args.get("base_branch", "dev")

VERIFIER_SCHEMA = {
    "type": "object",
    "properties": {
        "verifier": {
            "type": "string",
            "enum": ["frontend-architecture", "frontend-contracts-ui"],
        },
        "status": {"type": "string", "enum": ["PASS", "FAIL"]},
        "blocking_issues": {"type": "array", "items": {"type": "string"}},
        "warnings": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["verifier", "status", "blocking_issues", "warnings"],
}

verifiers = [
    {
        "key": "frontend-architecture",
        "role": "Frontend Architecture Verifier (Read-Only)",
        "prompt": (
            f"Frontend Architecture Verifier — Auditoría SOLO-LECTURA de src/.\n"
            f"NO modifiques ningún archivo.\n"
            f"1. Lee AGENTS.md, {design_path} y ejecuta `git diff {base_branch}..HEAD -- src/`.\n"
            f"2. Ejecuta desde la raíz: `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`.\n"
            f"3. Audita: standalone + signals + inject(), ausencia de imports de servidor (express, fs) "
            f"en código cliente, RenderMode en app.routes.server.ts, guards RBAC y presupuesto CSS < 4kB.\n"
            f"4. Devuelve JSON estricto con verifier='frontend-architecture', status='PASS' solo si blocking_issues está vacío."
        ),
    },
    {
        "key": "frontend-contracts-ui",
        "role": "Frontend Contracts & UI Verifier (Read-Only)",
        "prompt": (
            f"Frontend Contracts & UI Verifier — Auditoría SOLO-LECTURA de contratos, validaciones y UX.\n"
            f"NO modifiques ningún archivo.\n"
            f"1. Lee AGENTS.md, {spec_path}, {design_path} y ejecuta `git diff {base_branch}..HEAD -- src/`.\n"
            f"2. Audita: alineación 1:1 modelos TS <-> DTOs reales de tamanaco-back (sin campos inventados), "
            f"validaciones de formularios, estados obligatorios (loading/empty/error), ocultación RBAC en UI, "
            f"reutilización de tokens .ui-* / <app-icon>, accesibilidad y responsive móvil.\n"
            f"3. Devuelve JSON estricto con verifier='frontend-contracts-ui', status='PASS' solo si blocking_issues está vacío."
        ),
    },
]

phase("Parallel Read-Only Verification (Architecture + Contracts/UI)")


async def run_verifiers(scope):
    results = await parallel(
        verifiers,
        lambda v: agent(
            v["prompt"],
            schema=VERIFIER_SCHEMA,
            role=v["role"],
            model="pro",
        ),
    )
    log("Tokens consumidos en verificación:", tokens_used(scope)["total_tokens"])
    return results


results = await with_budget(
    run_verifiers,
    max_tokens=4_000_000,
    max_agents=2,
    max_seconds=420,
)

overall_pass = all(r["status"] == "PASS" for r in results)
summary = {
    "overall_status": "PASS" if overall_pass else "FAIL",
    "results": results,
}
log("Veredicto global de verificación:", summary["overall_status"])
print(json.dumps(summary, indent=2, ensure_ascii=False))
