//! Starts le-language-server with node. The server gives definitions, references, errors and the colors (semantic tokens).
use zed_extension_api as zed;

const SERVER: &str = "le-language-server";
/// The server of a checkout. scripts/sync.mjs sets LE_SERVER_PATH when it builds the extension. Without it, the server comes from npm.
const CHECKOUT_SERVER: Option<&str> = option_env!("LE_SERVER_PATH");

struct Le;

/// Installs the latest server from npm in the work folder of the extension, and gives its path.
fn npm_server(id: &zed::LanguageServerId) -> zed::Result<String> {
    use zed::LanguageServerInstallationStatus as Status;
    zed::set_language_server_installation_status(id, &Status::CheckingForUpdate);
    let installed = zed::npm_package_installed_version(SERVER)?;
    match zed::npm_package_latest_version(SERVER) {
        Ok(latest) if installed.as_deref() != Some(latest.as_str()) => {
            zed::set_language_server_installation_status(id, &Status::Downloading);
            let result = zed::npm_install_package(SERVER, &latest);
            // Without a connection, an older installed server is good enough.
            if installed.is_none() {
                result?;
            }
        }
        Err(error) if installed.is_none() => return Err(error),
        _ => {}
    }
    let folder = std::env::current_dir().map_err(|error| error.to_string())?;
    Ok(folder.join("node_modules").join(SERVER).join("dist/server.cjs").to_string_lossy().into_owned())
}

impl zed::Extension for Le {
    fn new() -> Self {
        Le
    }

    fn language_server_command(&mut self, id: &zed::LanguageServerId, worktree: &zed::Worktree) -> zed::Result<zed::Command> {
        let stdio = "--stdio".to_string();
        // A program on PATH can be a shell shim (pnpm): run it directly, its shebang starts node.
        let (command, args) = if let Some(program) = worktree.which(SERVER) {
            (program, vec![stdio])
        } else if let Some(path) = CHECKOUT_SERVER {
            let node = worktree.which("node").ok_or("le-language-server: node is not on PATH. Install Node.js 22 or later.")?;
            (node, vec![path.to_string(), stdio])
        } else {
            (zed::node_binary_path()?, vec![npm_server(id)?, stdio])
        };
        Ok(zed::Command { command, args, env: worktree.shell_env() })
    }
}

zed::register_extension!(Le);
