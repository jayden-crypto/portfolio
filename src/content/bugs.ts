// The bug ledger. Every row is a written-up draft with a runnable reproducer in a public repo; none has been
// filed upstream yet (PORTFOLIO_BRIEF.md, "Facts added"). Never label a row reported, confirmed or fixed
// until an issue exists and a maintainer has responded.
export type Bug = { lib: string; tool: "framebreaker" | "sametokens"; text: string; file: string; note?: string };

const FB = "https://github.com/jayden-crypto/framebreaker/blob/main/reports/";
const ST = "https://github.com/jayden-crypto/sametokens/blob/main/reports/";

export const BUGS: Bug[] = [
  { lib: "Polars", tool: "framebreaker", text: "lit(x) compared with a column built from a literal returns a length-1 result (a regression in 1.14.0).", file: `${FB}polars-scalar-column-literal-cmp.md` },
  { lib: "Polars", tool: "framebreaker", text: "median and linear quantile return NaN when the lower middle value is -inf.", file: `${FB}polars-median-neg-inf.md` },
  { lib: "DuckDB", tool: "framebreaker", text: "Filters pushed into Arrow scans use Arrow's float semantics (NaN, -0.0), so rows silently disappear.", file: `${FB}duckdb-arrow-pushdown-float-semantics.md` },
  { lib: "DuckDB", tool: "framebreaker", text: "ConstantExpression(float('nan')) still gives NULL.", file: `${FB}duckdb-python-nan-constant.md`, note: "An unfixed path of duckdb#4623, not a new bug." },
  { lib: "pandas", tool: "framebreaker", text: "Merging a numpy bool key with a bool[pyarrow] key that contains NA raises ArrowInvalid.", file: `${FB}pandas-merge-bool-mixed-backend.md` },
  { lib: "Narwhals", tool: "framebreaker", text: "Null-valued aggregations come back null-typed on PyArrow.", file: `${FB}narwhals-agg-null-dtype.md` },
  { lib: "Narwhals", tool: "framebreaker", text: "n_unique() returns NULL instead of 0 on an empty DuckDB relation.", file: `${FB}narwhals-duckdb-n-unique-empty.md` },
  { lib: "Narwhals", tool: "framebreaker", text: "pandas lit() mishandles nulls and dtypes: lit(None, Boolean) becomes False.", file: `${FB}narwhals-pandas-literal-dtypes.md` },
  { lib: "Narwhals", tool: "framebreaker", text: "to_arrow() on pandas leaks the index as __index_level_0__ after a filter.", file: `${FB}narwhals-pandas-to-arrow-index.md` },
  { lib: "Narwhals", tool: "framebreaker", text: "str.ends_with('') returns False on PyArrow.", file: `${FB}narwhals-pyarrow-ends-with-empty.md` },
  { lib: "Narwhals", tool: "framebreaker", text: "String methods on a literal receiver fail on PyArrow and pandas.", file: `${FB}narwhals-str-method-literal-receiver.md` },
  { lib: "Narwhals", tool: "framebreaker", text: "str.slice with a negative offset gives wrong results on DuckDB, PyArrow and pandas.", file: `${FB}narwhals-str-slice-negative-offset.md` },
  { lib: "llama.cpp", tool: "sametokens", text: "The Qwen2-family tokenizer skips the NFC normalizer (in llama.cpp and Ollama), so decomposed text is tokenized out of distribution.", file: `${ST}llamacpp-qwen2-nfc.md` },
  { lib: "llama.cpp", tool: "sametokens", text: "</s> in the end-of-generation list turns Qwen2's plain-text </s> into a control token.", file: `${ST}llamacpp-eog-lookalike.md` },
  { lib: "llama.cpp", tool: "sametokens", text: "Phi-4 special tokens lose rstrip, so messages that start with whitespace are tokenized differently.", file: `${ST}llamacpp-phi4-rstrip.md` },
  { lib: "transformers.js", tool: "sametokens", text: "rstrip/lstrip use JavaScript's trimStart()/trimEnd(), which strip U+FEFF; the Rust tokenizer keeps it.", file: `${ST}transformersjs-rstrip-whitespace.md` },
];

/** Already-known bugs framebreaker found again: shown only as rediscovered, never as finds. */
export const REDISCOVERED = [
  { label: "pandas#54911", href: "https://github.com/pandas-dev/pandas/issues/54911" },
  { label: "pandas#59106", href: "https://github.com/pandas-dev/pandas/issues/59106" },
  { label: "arrow#26214", href: "https://github.com/apache/arrow/issues/26214" },
  { label: "duckdb#14373", href: "https://github.com/duckdb/duckdb/issues/14373" },
];
