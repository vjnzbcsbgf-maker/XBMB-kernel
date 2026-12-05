#include <stdint.h>

#define PL011_BASE 0x09000000UL
#define UART_DR (*(volatile uint32_t *)(PL011_BASE + 0x00))
#define UART_FR (*(volatile uint32_t *)(PL011_BASE + 0x18))
#define UART_FR_TXFF (1U << 5)

__attribute__((section(".bss.stack"), aligned(16), used))
static uint8_t boot_stack[65536];

extern uint8_t boot_stack_top[];

static void uart_putc(char c) {
    while (UART_FR & UART_FR_TXFF) { }
    UART_DR = (uint32_t)c;
}

static void uart_write(const char *s) {
    while (*s) {
        if (*s == '\n') uart_putc('\r');
        uart_putc(*s++);
    }
}

void kernel_main(void) {
    (void)boot_stack;
    (void)boot_stack_top;
    uart_write("\n");
    uart_write("========================================\n");
    uart_write(" XBMB Kernel - ARM64 early boot\n");
    uart_write(" XNU / BSD / Mach research project\n");
    uart_write("========================================\n");
    uart_write("[OK] AArch64 entry point reached\n");
    uart_write("[OK] PL011 UART console online\n");
    uart_write("[INFO] Running on QEMU virt (TCG)\n");
    uart_write("[TODO] Exception vectors, MMU, allocator, scheduler, IPC, VFS\n");
    uart_write("[INFO] Early boot test passed; CPU halted in WFE loop.\n");
    for (;;) {
        __asm__ volatile("wfe");
    }
}
