.section .text.vectors, "ax"
.align 11
.global exception_vectors
.type exception_vectors, %function

.macro VECTOR target
    b \target
    .space 124
.endm

exception_vectors:
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR irq_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
    VECTOR exception_entry
.size exception_vectors, . - exception_vectors

.type exception_entry, %function
exception_entry:
    msr daifset, #0xf
    mrs x0, esr_el1
    mrs x1, elr_el1
    mrs x2, far_el1
    bl exception_panic
1:
    wfe
    b 1b
.size exception_entry, . - exception_entry

.type irq_entry, %function
irq_entry:
    // Preserve all general-purpose registers before entering C.
    sub sp, sp, #256
    stp x0, x1, [sp, #0]
    stp x2, x3, [sp, #16]
    stp x4, x5, [sp, #32]
    stp x6, x7, [sp, #48]
    stp x8, x9, [sp, #64]
    stp x10, x11, [sp, #80]
    stp x12, x13, [sp, #96]
    stp x14, x15, [sp, #112]
    stp x16, x17, [sp, #128]
    stp x18, x19, [sp, #144]
    stp x20, x21, [sp, #160]
    stp x22, x23, [sp, #176]
    stp x24, x25, [sp, #192]
    stp x26, x27, [sp, #208]
    stp x28, x29, [sp, #224]
    str x30, [sp, #240]
    bl irq_handler
    ldp x0, x1, [sp, #0]
    ldp x2, x3, [sp, #16]
    ldp x4, x5, [sp, #32]
    ldp x6, x7, [sp, #48]
    ldp x8, x9, [sp, #64]
    ldp x10, x11, [sp, #80]
    ldp x12, x13, [sp, #96]
    ldp x14, x15, [sp, #112]
    ldp x16, x17, [sp, #128]
    ldp x18, x19, [sp, #144]
    ldp x20, x21, [sp, #160]
    ldp x22, x23, [sp, #176]
    ldp x24, x25, [sp, #192]
    ldp x26, x27, [sp, #208]
    ldp x28, x29, [sp, #224]
    ldr x30, [sp, #240]
    add sp, sp, #256
    eret
.size irq_entry, . - irq_entry
