# XBMB — XNU / BSD / Mach Based Kernel

XBMB is an independent operating-system research project. The long-term goal is an original kernel and userland informed by Mach IPC/VM concepts and BSD interfaces, with upstream components reused only where their licenses and technical boundaries allow it.

## Current working deliverable: XBMB WebOS Lab 0.2.0-prealpha

The browser-based control desktop is designed for the Arduino UNO Q (ARM64, Debian 13) and can be opened from Safari, Firefox or another modern browser. It does not require X11, Wayland or a local desktop environment.

Implemented:
- Responsive desktop UI with System, Terminal, Files, PKX and Lab windows.
- Password login, HttpOnly/SameSite session cookie, 12-hour session expiry and login throttling.
- Host health API reporting architecture, CPU model, memory, uptime and load.
- Restricted terminal command broker. It does not invoke a shell or accept arbitrary host commands.
- File manager/editor confined to a persistent Docker volume at /workspace; text files are limited to 64 KiB.
- PKX prototype catalog and package registration/removal. It stores package metadata in the workspace; it does not install executable binaries yet.
- Authenticated audit endpoint for recent login, terminal, file and PKX events.
- Docker hardening: non-root user, read-only container root, dropped capabilities, no-new-privileges, PID/memory limits and loopback-only published port.

## Important limitations

- The repository now includes a minimal freestanding ARM64 early-boot kernel target. It is not yet a complete operating-system kernel.
- XNU, Mach and BSD have not been merged into a kernel. This is a substantial OS engineering project, not a configuration toggle.
- PKX has no binary package format, dependency solver, signing, remote repository client or executable installer yet.
- The Lab panel cross-compiles a small freestanding AArch64 boot-test ELF and starts it under QEMU TCG with a PL011 serial log. The current guest is an early-boot proof only, not a usable general-purpose operating system.
- No Firefox desktop is streamed from the UNO Q. WebOS itself is the browser desktop; links can be opened by the client device.
- No host shell, Docker socket or full host filesystem is exposed to the web application.

Docker containers share the Linux kernel of their host. The Lab builds the early-boot ELF and boots it with QEMU TCG. It currently prints a serial banner and halts; there is no root filesystem or userspace yet. On the UNO Q, QEMU TCG is the portable starting point; KVM must not be assumed available.

## Deploy on the UNO Q

```sh
git clone https://github.com/vjnzbcsbgf-maker/XBMB-kernel.git
cd XBMB-kernel
cp .env.example .env
```

Edit .env and set a unique, long password for XBMB_PASSWORD. Then run:

```sh
docker compose up -d --build
docker compose ps
curl -i http://127.0.0.1:8088/api/session
```

Open http://127.0.0.1:8088 on the UNO Q itself. Compose binds only to loopback. For remote access, put it behind a private Tailscale Serve endpoint; do not publish port 8088 to the public Internet.

## Architecture / next engineering milestones

1. Kernel specification: define CPU/boot target, ABI, memory model, scheduler, IPC, VFS and driver boundary.
2. Kernel foundations: exception vectors, MMU setup, physical memory allocator and interrupt controller support.
3. Userland: init, libc/ABI boundary, process model, shell and filesystem tools.
4. PKX: signed repository metadata, package archive format, dependency solver and transactional install/rollback.
5. QEMU Lab runner: isolated guest lifecycle, resource limits, snapshots and serial console; never expose the Docker socket. (Current TCG boot/stop and serial output are implemented.)
6. WebOS integration: guest console, logs, image management and role-based user access.

## Security notes

The web app is a private lab service, not an Internet-facing multi-tenant platform. Keep it behind Tailscale or another authenticated private access layer. The session store is in-memory and resets on container restart. Audit events are stored in the private workspace volume. Review the code before placing sensitive data in the workspace.

Repository: https://github.com/vjnzbcsbgf-maker/XBMB-kernel
