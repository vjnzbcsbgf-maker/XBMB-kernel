ENTRY(_start)
SECTIONS
{
    . = 0x40200000;
    .text : ALIGN(4096) {
        KEEP(*(.text.boot))
        KEEP(*(.text.vectors))
        *(.text*)
    }
    .rodata : ALIGN(4096) { *(.rodata*) }
    .data : ALIGN(4096) { *(.data*) }
    .bss (NOLOAD) : ALIGN(4096) {
        __bss_start = .;
        *(.bss.stack)
        *(.bss*)
        *(COMMON)
        . = ALIGN(16);
        __bss_end = .;
    }
    boot_stack_top = .;
    . = ALIGN(4096);
    __heap_start = .;
    __heap_limit = 0x4F000000;
    __kernel_end = .;
    /DISCARD/ : { *(.comment*) *(.note*) *(.eh_frame*) }
}
