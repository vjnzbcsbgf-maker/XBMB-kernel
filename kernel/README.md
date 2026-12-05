# ARM64 early-boot target

This directory contains the first freestanding AArch64 kernel experiment.

## Current behavior

- QEMU `virt` machine, Cortex-A57 CPU, TCG acceleration.
- Entry point at `0x40200000`.
- Establishes a private 64 KiB boot stack.
- Writes a boot banner through the QEMU PL011 UART at `0x09000000`.
- Halts in a `WFE` loop.

This is a boot proof, not yet an OS kernel. It has no exception vectors, MMU configuration, allocator, interrupt controller, scheduler, IPC, VFS, drivers or userspace.

## Build

On an AArch64 host with GCC/binutils:

```sh
make OUT=build
```

On x86-64 with the GNU AArch64 cross toolchain:

```sh
make CROSS_COMPILE=aarch64-linux-gnu- OUT=build
```

## Boot with QEMU

```sh
qemu-system-aarch64 \
  -machine virt,accel=tcg -nodefaults -cpu cortex-a57 -m 256M \
  -display none -monitor none -serial stdio \
  -no-reboot -device loader,file=build/xbmb.elf,cpu-num=0
```

The browser Lab uses the same fixed QEMU machine profile and stores the ELF and serial log in the private Docker workspace volume.
