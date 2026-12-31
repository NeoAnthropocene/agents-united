fn main() {
    println!("cargo::rerun-if-changed=Cargo.toml");
    // `include_media_dir!` lists the folder when the crate is compiled, and Cargo does not
    // watch a folder for a macro. Watching it here compiles the crate again when a file is
    // added to it.
    println!("cargo::rerun-if-changed=media");
}
