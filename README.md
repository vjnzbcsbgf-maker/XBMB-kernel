# XBMB WebOS 1.0.0

**XBMB — XNU / BSD / Mach Based Kernel** is an independent operating-system research project with a browser-native control desktop for ARM64 development boards.

This 1.0 release is a usable **WebOS control environment and kernel lab**, not a claim that the long-term XNU/Mach/BSD kernel is complete. The browser desktop runs on the UNO Q host and is accessed from Safari, Firefox or another modern browser. No local X11 or Wayland desktop is required.

## Included in 1.0

- Responsive desktop with System, Shell, Files, PKX, Lab, Browser launcher and Audit viewer.
- Password login, HttpOnly/SameSite session cookie, 12-hour expiry and login throttling.
- Host status API: CPU, architecture, RAM, uptime and load.
- Restricted command shell with a fixed command allowlist; it never launches a host shell.
- Workspace file manager with text editor, directory creation and deletion, confined to a persistent Docker volume.
- PKX local manifest catalog: search, register and unregister built-in package metadata. It does not install executable payloads.
- Audit log viewer for login, file, terminal, PKX and lab events.
- ARM64 freestanding kernel boot experiment and QEMU TCG build/start/stop/serial controls.
- Docker hardening: non-root process, read-only container root, dropped capabilities, no-new-privileges, PID/memory limits and loopback-only port binding.
- End-to-end API smoke test covers authentication, health, workspace read/write/delete, shell, PKX, audit and logout.\n- GitHub Actions checks JavaScript syntax, runs the API smoke test, builds the ARM64 kernel and runs a QEMU boot smoke test.

## What the kernel does today

The current guest is an early-boot proof for QEMU virt / AArch64:
- Enters at 0x40200000.
- Sets up a private 64 KiB stack.
- Writes a banner to the PL011 UART.
- Halts in a WFE loop.

It does **not** yet provide exception vectors, MMU, memory allocator, GIC interrupts, scheduler, process model, Mach IPC, VFS, drivers, libc, BSD userland or a graphical guest session. XNU/Mach/BSD source code has not been merged into this kernel.

## Application behavior

- **Browser:** opens HTTP(S) links in the browser on the device you're using. It does not stream a Firefox instance from the UNO Q.
- **Shell:** provides safe, fixed commands for workspace and system status; arbitrary host commands are intentionally unavailable.
- **Files:** operates only inside the persistent /workspace volume. Hidden internal state files are not exposed.
- **PKX:** is a local metadata registry, not yet a binary package manager. No remote package code is executed.
- **Lab:** builds the experimental ELF and runs it with QEMU TCG using a fixed 256 MiB guest memory profile.

Docker containers share the host Linux kernel. QEMU TCG is used to test the separate experimental ARM64 kernel; Docker alone cannot boot a different kernel.

## Deploy on Arduino UNO Q (Debian 13 ARM64)

```sh
git clone https://github.com/vjnzbcsbgf-maker/XBMB-kernel.git
cd XBMB-kernel
cp .env.example .env
```

Set a unique password in .env:

```sh
python3 -c 'import secrets; print("XBMB_PASSWORD="+secrets.token_urlsafe(32))'
```

Copy that generated line into .env, then build and start:

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 xbmb-web
```

Open http://127.0.0.1:8088 on the UNO Q. The port is deliberately bound to loopback. For remote access, use a private Tailscale Serve endpoint; do not publish port 8088 to the public Internet.

To update:

```sh
cd ~/XBMB-kernel
git pull --ff-only
docker compose up -d --build
```

## Lab workflow

1. Sign in to XBMB WebOS.
2. Open **Lab**.
3. Select **Compilar kernel**.
4. When the build succeeds, select **Iniciar QEMU**.
5. Read the serial output in the console panel; select **Detener** when finished.

The QEMU guest is emulated using TCG and is not expected to provide native board performance.

## Security boundaries

- Never expose the Docker socket or host root filesystem to the web application.
- The web terminal does not run arbitrary shell commands.
- Workspace paths reject traversal and symbolic links.
- Keep the service behind private access. The included authentication is intended for a single-user private lab, not an Internet-facing multi-tenant service.
- Session memory resets when the container restarts; sign in again afterward.
- Audit records are stored in the private persistent workspace.

## Roadmap beyond 1.0

1. AArch64 exception vectors, MMU and physical memory management.
2. GIC support, timer interrupts, scheduler and context switching.
3. IPC primitives and a Mach-inspired task/port model.
4. VFS, device model and BSD-inspired syscall/userland ABI.
5. PKX signed archives, trusted repositories, dependency solver and transactional installation.
6. A bootable guest root filesystem and a genuinely remote graphical application environment.

## License

The project should not incorporate XNU or BSD source files until the exact source, license terms and required notices are reviewed. The present early-boot implementation is original project code.
