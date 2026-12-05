# XBMB — XNU / BSD / Mach Based Kernel

XBMB is an independent operating-system research project inspired by the architecture and ideas of XNU, Mach and BSD. It aims to develop its own kernel and userland while reusing only components whose licenses and technical interfaces permit it.

## Product direction

**XBMB WebOS is browser-native.** The desktop, shell interface, file manager, PKX interface, settings and system monitor are presented through a web application. There is no requirement for X11, Wayland, KDE or a local graphical compositor for the management desktop.

The Arduino UNO Q (ARM64, Debian 13) is the intended always-on development host. A browser on a phone or computer connects to the UNO Q to access the XBMB control desktop.

## Architecture

- **XBMB Kernel:** independent kernel project; Mach-inspired IPC and VM concepts, BSD-derived interfaces/subsystems where licensing allows.
- **XBMB WebOS:** browser desktop and window manager UI.
- **XBMB Shell:** command interface; web terminal must be backed by a narrowly scoped, authenticated command service before it can execute anything.
- **PKX:** planned package manager, fork/derivative of pkg with XBMB metadata and repository support. It is not implemented yet.
- **XBMB Lab:** ARM64 container for build tools, tests and QEMU. Docker containers share the host kernel; they do not boot a new kernel. A guest XBMB kernel must run under QEMU or on bare metal.
- **XBMB Control API:** planned authenticated API for VM lifecycle, logs, package operations and system metrics.

## Current status: WebOS foundation (0.1.0-prealpha)

Implemented:
- Responsive browser desktop shell with top menu and Dock.
- Window panels for System, Terminal preview, Files and PKX.
- Node.js health endpoint reporting host architecture, uptime, load and memory.
- ARM64-compatible Docker build and Compose configuration.
- Container runs as an unprivileged user, read-only root filesystem, dropped Linux capabilities, no-new-privileges and loopback-only published port.

Not implemented yet:
- XBMB kernel boot, Mach/BSD subsystem integration or hardware drivers.
- Real process execution from the web terminal.
- File browsing or mutation on the host.
- PKX package installation, repositories or dependency resolver.
- QEMU guest lifecycle, snapshots or serial console.
- User authentication and multi-user authorization.

The web terminal is deliberately a preview and does not execute host commands. Do not expose the service publicly until authentication, authorization, CSRF protections and audit logging are implemented.

## Run on the UNO Q

From the repository directory:

```sh
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:8088/api/health
```

Open locally at `http://127.0.0.1:8088`. The Compose port is bound to loopback only. To access it remotely, use a private Tailscale Serve configuration after confirming the service is reachable locally; do not publish port 8088 to the public Internet.

## Development principles

1. Keep the browser desktop separate from privileged host operations.
2. Never expose a raw shell, Docker socket, or host filesystem to the browser.
3. Run kernel builds and guest VMs in isolated, resource-limited workers.
4. Keep upstream BSD/XNU attribution and license notices with every imported component.
5. Test kernel code in QEMU before attempting hardware boot.

## Repository

https://github.com/vjnzbcsbgf-maker/XBMB-kernel
