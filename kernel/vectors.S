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
