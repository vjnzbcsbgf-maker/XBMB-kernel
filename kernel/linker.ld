ENTRY(_start)
SECTIONS
{
    . = 0x40200000;
    .text : ALIGN(4096) {
        KEEP(*(.text.boot))
        *(.text*)
    }
    .rodata : ALIGN(4096) { *(.rodata*) }
    .data : ALIGN(4096) { *(.data*) }
    .bss (NOLOAD) : ALIGN(4096) {
        __bss_start = .;
        *(.bss.stack)
        *(.bss*)
        *(COMMON)
        __bss_end = .;
    }
    boot_stack_top = .;
    /DISCARD/ : { *(.comment*) *(.note*) *(.eh_frame*) }
}
