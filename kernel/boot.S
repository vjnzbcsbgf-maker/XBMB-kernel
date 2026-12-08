 .section .text.boot, "ax"
.global _start
.type _start, %function
.extern kernel_main
.extern exception_vectors
.extern __bss_start
.extern __bss_end

_start:
    msr daifset, #0xf

    // Enter EL1h when QEMU starts the CPU at EL2.
    mrs x0, CurrentEL
    cmp x0, #0x8
    b.ne 1f
    mov x0, #(1 << 31)
    msr hcr_el2, x0
    mov x0, #3
    msr cnthctl_el2, x0
    msr cntvoff_el2, xzr
    mov x0, #0x3c5
    msr spsr_el2, x0
    adr x0, 1f
    msr elr_el2, x0
    eret

1:
    // Clear .bss before using the boot stack or global state.
    ldr x0, =__bss_start
    ldr x1, =__bss_end
2:
    cmp x0, x1
    b.hs 3f
    str xzr, [x0], #8
    b 2b

3:
    ldr x0, =boot_stack_top
    mov sp, x0

    // Install the 2 KiB-aligned EL1 exception vector table.
    adrp x0, exception_vectors
    add x0, x0, :lo12:exception_vectors
    msr vbar_el1, x0
    isb

    bl kernel_main
4:
    wfe
    b 4b
.size _start, . - _start
