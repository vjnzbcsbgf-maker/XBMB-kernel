# XBMB Kernel / WebOS 0.2

**XBMB — XNU / BSD / Mach Based Kernel** is an independent ARM64 operating-system research project. It combines an original freestanding kernel core, a BSD-inspired userland direction, a Mach-inspired task/port IPC model, and a browser-based administration environment.

This release is a real bootable kernel-core milestone, not a claim of feature parity with XNU, FreeBSD, or macOS. The guest still runs under QEMU TCG and does not replace the Linux kernel on the Arduino UNO Q host.

## Kernel core 0.2

The AArch64 guest now provides:

- EL2-to-EL1 transition when QEMU starts at EL2.
- A cleared BSS region and dedicated 64 KiB boot stack.
- A 2 KiB-aligned EL1 exception vector table.
- Fatal exception diagnostics reporting ESR_EL1, ELR_EL1 and FAR_EL1 over PL011 UART.
- A bounded early heap allocator with alignment checks.
- Mach-inspired kernel message ports with bounded FIFO queues.
- Boot-time allocator and IPC self-tests.
- QEMU `virt` / Cortex-A57 / TCG build and boot validation.

The current kernel is still an early microkernel core. It does not yet implement a GIC interrupt controller, timer interrupts, preemptive context switching, process address spaces, a configured MMU, user mode, a VFS, a full syscall ABI, or hardware drivers beyond the QEMU PL011 console.

## WebOS control environment

- Responsive browser desktop with System, Shell, Files, PKX, Lab, Browser launcher and Audit viewer.
- Password login, HttpOnly/SameSite session cookie, 12-hour expiry and login throttling.
- Host status API and restricted command shell.
- Workspace file manager confined to a persistent Docker volume.
- Audit log for login, file, terminal, PKX and lab events.
- QEMU build/start/stop/serial controls.

The browser desktop runs on the UNO Q host and is accessed from Safari, Firefox or another modern browser. It does not require X11 or Wayland on the board.

## PKX status

PKX is still a local manifest catalog. It can register and remove package metadata, but it does not yet install executable archives, resolve dependencies, verify signatures or perform transactional upgrades. Those features require a defined archive format, trusted signing keys, a dependency solver, and safe install/rollback semantics. The web API deliberately does not execute arbitrary package scripts on the host.

## Build everything with Docker Compose

On the Arduino UNO Q (Debian 13 ARM64):

```sh
git clone https://github.com/vjnzbcsbgf-maker/XBMB-kernel.git
cd XBMB-kernel
cp .env.example .env
```

Generate a strong local password:

```sh
python3 -c 'import secrets; print("XBMB_PASSWORD="+secrets.token_urlsafe(32))'
```

Put the generated line in `.env`, then run:

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 xbmb-web
```

**The image build compiles the ARM64 kernel.** On first startup, the prebuilt ELF is copied into the persistent guest workspace, so the Lab is ready without needing to press Build first. The Lab can still rebuild the guest on demand.

Open `http://127.0.0.1:8088` on the UNO Q. The port is intentionally bound to loopback. For remote access, publish it privately with Tailscale Serve; do not expose it to the public Internet.

## Kernel Lab

1. Sign in to XBMB WebOS.
2. Open **Lab**.
3. The prebuilt ARM64 kernel should already be marked as built.
4. Select **Iniciar QEMU**.
5. Read the PL011 serial output in the console panel.
6. Select **Detener** to stop the guest.

The QEMU guest is emulated with TCG. It is a development/test target, not native board execution.

## Architecture roadmap

1. Configure translation tables and enable the MMU.
2. Add GICv2 interrupt-controller support and architectural timer interrupts.
3. Implement context switching, scheduler, task lifecycle and user/kernel boundaries.
4. Add a capability-oriented Mach-inspired IPC and port-rights model.
5. Add VFS, block devices and a documented BSD-inspired syscall ABI.
6. Build a minimal guest root filesystem and native userland.
7. Evolve PKX into a signed, content-addressed package manager with dependency solving and transactional install/rollback.
8. Add security policies, process isolation, audit controls and reproducible builds.

## Security boundaries

- Never mount the Docker socket or host root filesystem into the web application.
- The web terminal uses a fixed command allowlist and does not run arbitrary host shell commands.
- Keep the service behind private access. The included authentication is for a single-user private lab, not an Internet-facing multi-tenant service.
- Docker containers share the host Linux kernel. QEMU is what executes the separate XBMB guest kernel.
- Do not merge XNU or BSD source files without reviewing their exact source licenses and notices.

## License

The current kernel-core implementation is original project code. Review and document licenses for any future imported components before integration.
