SOURCE_CODE_EXTENSIONS = {
    ".py", ".pyi", ".js", ".jsx", ".ts", ".tsx", ".java", ".go", ".rs",
    ".cpp", ".cc", ".cxx", ".c", ".h", ".hpp", ".cs", ".rb", ".php",
    ".swift", ".kt", ".kts", ".scala", ".sql", ".sh", ".bash", ".vue",
    ".svelte",
}

TEAM_BURNOUT_THRESHOLD = 50.0
TEAM_OWNERSHIP_BUS_FACTOR_THRESHOLD = 2

GENERATED_OR_DEBUG_SEGMENTS = (
    "/dist/", "/build/", "/coverage/", "/generated/", "/debug/", "/node_modules/",
    "/vendor/", "/target/",
)


def is_reportable_source_file(path: str) -> bool:
    normalized = str(path or "").replace("\\", "/").strip().lower()
    if not normalized:
        return False
    suffix = "." + normalized.rsplit(".", 1)[-1] if "." in normalized else ""
    if suffix not in SOURCE_CODE_EXTENSIONS:
        return False
    if any(segment in f"/{normalized.strip('/')}/" for segment in GENERATED_OR_DEBUG_SEGMENTS):
        return False
    base = normalized.rsplit("/", 1)[-1]
    if any(marker in base for marker in (".min.", ".debug.", ".generated.", ".test.", ".spec.")):
        return False
    return True
