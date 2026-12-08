mod workspace;
mod git;
mod terminal;
mod ow;
mod discord;
mod owunit;

use std::{collections::HashMap,path::PathBuf,sync::{Arc,Mutex}};


// Captured, non-interactive child processes must not create visible consoles
// when the Windows GUI executable has no attached console. Leave PTYs alone.
pub(crate) fn background_command(program: impl AsRef<std::ffi::OsStr>) -> std::process::Command {
 let mut command = std::process::Command::new(program);
 #[cfg(windows)]
 {
  use std::os::windows::process::CommandExt;
  const CREATE_NO_WINDOW: u32 = 0x0800_0000;
  command.creation_flags(CREATE_NO_WINDOW);
 }
 command
}

#[cfg(test)]
mod background_process_tests {
 use super::background_command;

 #[test]
 fn captures_output_and_exit_status() {
  #[cfg(windows)]
  let output = background_command("cmd.exe").args(["/D", "/C", "echo owler-probe"]).output().unwrap();
  #[cfg(not(windows))]
  let output = background_command("sh").args(["-c", "printf owler-probe"]).output().unwrap();
  assert!(output.status.success());
  assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "owler-probe");
 }

 #[cfg(windows)]
 #[test]
 fn background_process_has_no_console() {
  let script = r#"Add-Type -Namespace Owler -Name ConsoleProbe -MemberDefinition '[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern System.IntPtr GetConsoleWindow();'; if ([Owler.ConsoleProbe]::GetConsoleWindow() -ne [System.IntPtr]::Zero) { exit 1 }; exit 0"#;
  let output = background_command("powershell.exe")
   .args(["-NoProfile", "-NonInteractive", "-Command", script])
   .output().unwrap();
  assert!(output.status.success(), "console probe failed: {}", String::from_utf8_lossy(&output.stderr));
 }
}

pub struct AppState {
 // `workspace` is the active/primary root (drives git, terminal, OW compile).
 // `roots` holds every open folder; roots[0] mirrors `workspace`.
 pub workspace:Mutex<Option<PathBuf>>,
 pub roots:Mutex<Vec<PathBuf>>,
 pub sessions:Mutex<HashMap<String,Arc<terminal::TerminalSession>>>,
 pub discord:Arc<Mutex<discord::Discord>>,
 pub runtime_extensions:Mutex<HashMap<PathBuf,Vec<PathBuf>>>,
}

#[cfg_attr(mobile,tauri::mobile_entry_point)]
pub fn run(){
 let mut builder=tauri::Builder::default()
 .plugin(tauri_plugin_dialog::init())
 .plugin(tauri_plugin_opener::init());
 #[cfg(not(any(target_os="android",target_os="ios")))]
 {
  builder=builder
   .plugin(tauri_plugin_process::init())
   .plugin(tauri_plugin_updater::Builder::new().build());
 }
 builder
 .manage(AppState{workspace:Mutex::new(None),roots:Mutex::new(Vec::new()),sessions:Mutex::new(HashMap::new()),discord:Arc::new(Mutex::new(discord::Discord::default())),runtime_extensions:Mutex::new(HashMap::new())})
 .invoke_handler(tauri::generate_handler![
    workspace::set_workspace,workspace::get_workspace,workspace::list_files,
    workspace::read_file,workspace::write_file,workspace::write_file_checked,workspace::sync_workspace,workspace::new_entry,
    workspace::rename_entry,workspace::delete_entry,workspace::copy_entry,workspace::create_project,
    workspace::workspace_roots,workspace::add_root,workspace::remove_root,workspace::set_primary_root,
    git::git_status,git::git_action,git::git_branches,git::git_clone,git::github_publish,git::github_pr_list,git::github_pr_create,
    git::github_auth_status,git::github_token_login,git::github_logout,
    git::github_collaborators,git::github_collaborator_add,git::github_collaborator_remove,
    terminal::terminal_start,terminal::terminal_write,terminal::terminal_stop,terminal::terminal_history,terminal::terminal_resize,
    owunit::ow_test,owunit::create_owunit_test,
    terminal::ow_task,terminal::ow_serve,terminal::reload_dependencies,ow::ow_toolchain_info,ow::set_runtime_extensions,ow::get_runtime_extensions,ow::ow_check,ow::ow_entry,ow::environment_status,
    discord::discord_activity,discord::discord_clear,
 ])
 .run(tauri::generate_context!())
 .expect("Owler IDE could not start");
}
