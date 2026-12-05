# OWler IDE and the current OW compiler

OWler pins an exact source commit of the [OW compiler](https://github.com/OW-Programing-Language/ow-lang)
when packaging installers. The v0.3.0 default is `c771589f9bb24926d79e20f7e6c709359d984eb1`, the ecosystem reference from OWLang PR #71. See `scripts/bundle-ow.mjs` for the default revision.
To test another compiler during development, set `OWLER_OW_BIN`; during bundling
use `OW_REF`. An older compiler cannot understand newly introduced syntax.

## Editor syntax and commands

The **preferred YAML-style function signature** is:

```ow
fn greet(name: string):
  returns: string
  return: "Hello " + name
```

- `name: type` declares a typed argument; `returns: type` declares the
  return type at the beginning of a function/method body.
- `return:` is the executable return statement, different from `returns:`.
- The old `fn greet(name string) -> string:` remains valid.
- Monaco provides YAML function snippets, hover documentation, contextual
  type completions and an **opt-in quick fix** converting compatible legacy
  `fn` header lines to YAML-style declarations.
- The explorer already supports right-click **Reload Dependencies** on a
  project-root `dependencies.yml`.
- **Run OW** uses the JVM-hosted interpreter; **Build** invokes the current
  native compiler; **LLVM IR** runs `ow llvm` and saves `.ll` files under
  `build/owler/<relative-source>.ll` in the project.
- OWUnit test gutter icons, single-test filters, full test explorer, and
  `@Test` / `@BeforeEach` / `@AfterEach` are already integrated.

## Compiler feature matrix

| Feature | `ow run` interpreter | Experimental `ow build` / `ow llvm` |
|---|---|---|
| YAML-style `name: type` / `returns: type` | Yes | Yes |
| `@Test` and `ow test` with hooks | Yes | Not supported as native tests |
| `throw`, `try`, `catch`, `finally` | Yes | Not yet supported |
| Integer arrays and `array(count, fill)` | Yes | Yes (i32 elements) |
| Array aliases, indexed updates and memory cleanup | Yes | Yes (reference counting) |
| Typed array function parameters and returns | Yes | Yes (annotated) |
| UTF-8 string literals, comparison, `len` | Yes | Yes |
| Native `string + string` and memory cleanup | Yes | Yes |
| Mixed string/number concatenation | Yes | Not yet supported |
| String arrays (`string_array`) | Yes | Yes, typed reference-counted native arrays |
| `int_map`, `string_map`, `mixed_map`, nested dictionaries | Yes | Experimental native hash maps, no cycles/array or object values |
| `map_keys`, `map_values`, `mixed_array` | Yes | Ordered snapshots; mixed arrays are read-only |
| Class/object features | Yes | Restricted `@Native` classes, typed fields, dynamic defaults, supported inheritance and dispatch; no arbitrary object escape or strong-reference cycles |
| Floating point | Yes | Supported double operations and C ABI |
| `extern fn`, `ptr`, `callback_int` | Not executable as foreign calls | LLVM emission and explicit C linking |
| Native system file/JSON/clock APIs | Separate interpreter APIs | POSIX C runtime; manual linking with system libraries |
| Component annotations, generated repositories, transactions, module discovery | Yes (repositories and transactions need Night JDBC) | No |
| Static module calculus and supported functors | Yes | Partial native lowering |
| Night web routes / GUI runtime | Yes | Packaged runtime, not native LLVM |

**Important:** `ow build` generates native executables **only for the
currently supported subset**. Owler does not treat a successful JVM run as proof
that native compilation will work. `ow package --type web` bundles an OW
runtime; it is not a fully native LLVM web executable.

## New-project files

- `src/main.ow`: tiny YAML-style Hello World program.
- `examples/native-features.ow`: an interpreter/native compatible example
  of arrays, function calls and dynamic Unicode strings.
- `examples/native-objects.ow`: restricted native classes with typed dynamic field defaults.
- `tests/ExampleTest.ow`: OWUnit starter.
- `dependencies.yml`: pinned dependencies for the project.

Run the native example using **Build** or **LLVM IR** while the example tab is
open, or execute from a terminal:

```sh
ow check examples/native-features.ow
ow run examples/native-features.ow
ow llvm examples/native-features.ow build/native-features.ll
ow build examples/native-features.ow
ow test tests/
```

The bundled Java toolchain is still needed **at compile time**, but a
successfully compiled native program does not need the JVM **at runtime**.

## Native system ABI (Linux)

The installer stages the exact compiler's `native-system/` sources beside
`OwIDE.jar` under its `ow-toolchain` resources directory. This is not a
precompiled native SDK. Ordinary **Build** remains the real `ow build` command.
For external C bindings, emit LLVM IR and explicitly link the required sources.
Example using a terminal in an empty scratch directory:

```sh
# Set OW_TOOLCHAIN to the installed ow-toolchain directory.
sys="$OW_TOOLCHAIN/native-system"
java -jar "$OW_TOOLCHAIN/OwIDE.jar" llvm "$sys/extra_smoke.ow" extra.ll
clang extra.ll "$sys/ow_system.c" "$sys/ow_system_extra.c" \
  $(pkg-config --cflags --libs yaml-0.1 libcurl openssl sqlite3 json-c) -o extra
./extra
```

This POSIX smoke requires libcurl >= 7.85, libyaml, OpenSSL, SQLite, json-c,
Clang and timezone data. It writes a local smoke-test file; run in a fresh
directory. Windows/macOS native system linking is not certified. Pure OW native
objects and the IDE's interpreter workflows are separate from this ABI.

## OWUnit suite actions

**Run All Tests** runs the primary project's `tests/` directory, while
**Run File Tests** runs every test in the active file. Right-click a folder
to test a different directory. Each executed method displays its latest real
pass/fail result in the editor gutter; tests that were not executed remain
unmarked. The Tests panel shows totals and failure messages. Editing in OWler
invalidates the gutter results; rerun the tests after changing source on disk.
OWUnit remains interpreter-based.

## Runtime extensions and framework projects

The actual bundled source commit is displayed in Tools, read from build-time toolchain.json (including a developer OW_SOURCE_DIR override). Select trusted JARs in Tools > JVM Runtime Extensions. Selected files apply to the primary workspace and persist in memory for the IDE session only. Run, Check, Test and web preview launch the bundled JVM with `-cp` and `dev.oreo.Main`. No project-controlled automatic extension discovery, no automatic JAR downloads, no automatic packaging of JVM extensions. Select the corresponding Night platform or OWCord bridge JAR after building it from the pinned framework repository. The OWCord template requires Discord credentials in the inherited environment. The Night starter runs an annotated GET endpoint without a database; the repository example requires Night JDBC setup. flOW starter demonstrates typed service lifecycle. Completion is heuristic over open editor models, not a language server; repository suggestions only appear for recognizable typed receivers.
