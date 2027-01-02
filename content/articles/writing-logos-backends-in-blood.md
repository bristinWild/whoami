**I built an SDK that lets you write the backend of a Logos app in Blood. This is how it works, and where it got difficult.**

[Logos](https://logos.co) apps run inside Basecamp, a desktop app. An app has two parts: a screen written in QML, and a backend, called a module, that does the work. Modules are normally written in C++, and Logos has an official SDK for Rust.

[Blood](https://blood-lang.org/) is a young compiled language. Its functions declare what they use, such as files or the network, and the compiler checks it. I wanted to write Logos modules in it, so I built the [Logos Blood SDK](https://github.com/bristinWild/logos-blood-sdk).

It's an early version. The design follows the [Rust SDK](https://github.com/logos-co/logos-rust-sdk), and most of the interesting problems came from the places where Blood works differently.

## What a module looks like to Logos

Logos doesn't know what language a module is written in. It loads a plugin, and the plugin answers 12 C functions. These are the main ones:

| Function | What it does |
| --- | --- |
| `logos_module_dispatch` | Runs a method, with its arguments as JSON |
| `logos_module_get_methods` | Lists the methods and events |
| `logos_module_set_context` | Gives the module its own storage folder |
| `logos_module_set_emit_callback` | Gives the module a way to send events |
| `logos_module_about_to_unload` | Tells the module to shut down |

If a language can be called from C, and can call C, it can be used for a module. Blood can do both. So the SDK's job is to connect those 12 functions to ordinary Blood code, without the author ever seeing them.

## What you write

It starts with a contract. This one is from the starter app, which keeps a list of notes:

```text
module notes_core {
  version "0.1.0"

  type Note {
    id: int
    text: tstr
  }

  method list() -> [Note]
  method add(text: tstr) -> Note
  method remove(id: int) -> bool

  event changed(count: int)
}
```

Then you write the methods in Blood. Here is `add`, with its helper functions left out:

```rust
pub layer Module.Live(data: logos.State<Data>): Module
    needs { logos.Host, std.sys.Fs }
{
    fn add(text: str) -> Note fails { logos.Error } {
        let notes = current(data)?
        let id = notes.add(text)?
        replace(data, notes)?
        Note { id: id, text: text.trim().clone() }
    }
}
```

Three things to notice:

- **`Module` and `Note` are generated** from the contract. If a method is missing or has the wrong type, the build stops.
- **`needs` lists what the code touches.** This module talks to Logos and uses files. Without `std.sys.Fs` in that list, file access doesn't compile.
- **`fails` says that a method can return an error.** An empty note ends with `fail logos.error("empty_note", "A note needs some text")`, and the screen receives that code and message.

## From source to package

One build command does the rest:

```text
notes_core.lidl
   |
   +--> SDK's generator ----> generated.blood --+
   |                          module.blood -----+--> static library
   |                                                      |
   +--> Logos's builder ----> C++/Qt code ------------> plugin <-- logos_blood.c
                                                          |
                                                     .lgx package
```

1. **Generate.** The SDK's code generator, itself written in Blood, reads the contract and writes the Blood types, the JSON conversion and the exported functions. It uses Logos's own parser, so it reads contracts the same way as the rest of Logos.
2. **Compile.** Blood compiles the generated code and yours into one static library.
3. **Link.** Logos's module builder links the library, a small C file and its own C++ code into the plugin.
4. **Package.** The plugin goes into an `.lgx` file, which Basecamp can install.

[Nix](https://nixos.org/) runs these steps, so every tool has a fixed version.

## What happens in a call

Say the user presses **Add** in the notes app:

1. The screen calls `add` on `notes_core`.
2. Logos calls `logos_module_dispatch("add", "[\"buy milk\"]")`.
3. The C file takes a lock and passes the text to Blood.
4. The generated code finds the method, turns the JSON into a `str`, and runs your `add`.
5. The result goes back as JSON, copied into memory that Logos can keep.

Events go the other way. `emit_changed(3)` in Blood becomes a call to the function Logos supplied at startup, and the screen updates.

## The difficult parts

### Blood has no global variables

A module has to remember things between calls: its data, its storage folder, its connections to other modules. In Rust, the generated code can keep those in a `static`. Blood has no equivalent, and it frees the memory a call used when that call returns.

That's why the SDK has a C file of about 500 lines. It keeps everything that must outlive a call. The module's data stays in Blood's own shared state, and C holds only a number that refers to it. Text that has to outlive a call is always copied, so neither side keeps a pointer into memory that the other may free.

### One lock, and when to let go of it

Logos can call a module from different threads. To keep this safe, only one thread at a time runs Blood code.

A plain lock creates a deadlock, though. Suppose module A calls module B and waits for the answer. Before answering, B calls A. That second call needs the lock, which A's waiting thread is still holding. Neither can continue.

So the C file releases the lock before every call into Logos and takes it again afterwards. The cost is that the module's data may have changed while you waited, which is why changes go through `data.change`: it applies the whole change at once, or not at all.

### A crash shouldn't stop the module

If Blood code divides by zero, the runtime stops that call and reports it. The C file turns the report into an error for the caller:

```json
{
  "code": "dispatch_failed",
  "message": "trap: division_by_zero in ... at module.blood:84",
  "origin": "notes_core"
}
```

The message names the file and line that crashed (shortened here). The module keeps running. If the crash happened halfway through a `data.change`, the data is still what it was before.

## Testing without Logos

Because file access is declared, a test can replace it. This test runs against files in memory:

```rust
test "a damaged file is an error, not an empty list" {
    provide { std.sys.MemFs } {
        std.sys.write_text("/notes.json", "{oops")?
        assert (try load("/notes.json")).is_err()
    }
}
```

The code being tested is the same code that runs in Basecamp. Only the supplied file system differs.

Those tests can't show that the connection to Logos works, so a second set loads a demo module into the real Logos host. It checks calls, events, errors, crashes, and how the module calls and listens to another one written in Rust.

## Rust or Blood?

| | Rust SDK | Blood SDK |
| --- | --- | --- |
| Made by | The Logos team | Me, independently |
| Contract | `.lidl`, or generated from Rust code | `.lidl` |
| Calls at the same time | Optional | One at a time |
| Declares files and network use | No | Yes, checked by the compiler |
| Maturity | Further along | Early version |

For something you depend on today, use Rust. Use Blood if you like the language, or want to see in the code what a module can touch. You don't have to choose for a whole app, because both languages use the same 12 functions and the same call format, so modules can be mixed.

One limit to know about: `needs` is a check by the compiler, not a sandbox. It tells you what Blood code uses. It doesn't stop a hostile plugin.

## Try it

You need [Nix](https://nixos.org/download/) with flakes turned on. In an empty folder:

```bash
nix flake init -t github:bristinWild/logos-blood-sdk
git init && git add .
nix run .
```

That opens the notes app. The [getting-started guide](https://github.com/bristinWild/logos-blood-sdk/blob/main/docs/getting-started.md) continues from there to an app installed in Basecamp.

I've tested it in Basecamp on a Mac with Apple Silicon. Linux support is newer, and Windows and Intel Macs aren't supported yet. Blood itself still changes between versions, so expect some breakage.

If you try it and something fails, [open an issue](https://github.com/bristinWild/logos-blood-sdk/issues).

---

## Sources

- [Logos Blood SDK](https://github.com/bristinWild/logos-blood-sdk)
- [A longer comparison with the Rust SDK](https://github.com/bristinWild/logos-blood-sdk/blob/main/docs/rust-and-blood.md)
- [Logos Rust SDK](https://github.com/logos-co/logos-rust-sdk)
- [Logos Module Builder](https://github.com/logos-co/logos-module-builder)
- [Blood](https://blood-lang.org/)
