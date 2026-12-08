#include <stddef.h>
#include <stdint.h>

#define PL011_BASE 0x09000000UL
#define UART_DR (*(volatile uint32_t *)(PL011_BASE + 0x00))
#define UART_FR (*(volatile uint32_t *)(PL011_BASE + 0x18))
#define UART_FR_TXFF (1U << 5)
#define GICD_BASE 0x08000000UL
#define GICC_BASE 0x08010000UL
#define GICD_CTLR (*(volatile uint32_t *)(GICD_BASE + 0x000))
#define GICD_ISENABLER0 (*(volatile uint32_t *)(GICD_BASE + 0x100))
#define GICC_CTLR (*(volatile uint32_t *)(GICC_BASE + 0x000))
#define GICC_PMR (*(volatile uint32_t *)(GICC_BASE + 0x004))
#define GICC_IAR (*(volatile uint32_t *)(GICC_BASE + 0x00C))
#define GICC_EOIR (*(volatile uint32_t *)(GICC_BASE + 0x010))
#define TIMER_IRQ_ID 30U
#define PORT_LIMIT 16U
#define PORT_QUEUE_DEPTH 8U
#define MESSAGE_BYTES 48U

extern uint8_t boot_stack_top[];
extern uint8_t __heap_start[];
extern uint8_t __heap_limit[];

__attribute__((section(".bss.stack"), aligned(16), used))
static uint8_t boot_stack[65536];

static uintptr_t heap_cursor;
static volatile uint64_t timer_ticks;

typedef struct {
    uint32_t id;
    uint32_t length;
    uint8_t data[MESSAGE_BYTES];
} xbmb_message_t;

typedef struct {
    uint8_t active;
    uint8_t head;
    uint8_t tail;
    uint8_t count;
    xbmb_message_t queue[PORT_QUEUE_DEPTH];
} mach_port_t;

static mach_port_t ports[PORT_LIMIT];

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

static void uart_hex(uint64_t value) {
    static const char digits[] = "0123456789abcdef";
    uart_write("0x");
    for (int shift = 60; shift >= 0; shift -= 4) {
        uart_putc(digits[(value >> shift) & 0xf]);
    }
}

static void panic(const char *reason) {
    uart_write("\n[XBMB PANIC] ");
    uart_write(reason);
    uart_write("\n");
    for (;;) __asm__ volatile("wfe");
}

void exception_panic(uint64_t esr, uint64_t elr, uint64_t far) {
    uart_write("\n[XBMB EXCEPTION] ESR=");
    uart_hex(esr);
    uart_write(" ELR=");
    uart_hex(elr);
    uart_write(" FAR=");
    uart_hex(far);
    uart_write("\nCPU halted for diagnosis.\n");
    for (;;) __asm__ volatile("wfe");
}

static void *kmalloc(size_t size, size_t alignment) {
    if (alignment == 0 || (alignment & (alignment - 1U)) != 0) return NULL;
    uintptr_t cursor = (uintptr_t)heap_cursor;
    if (cursor > (uintptr_t)__heap_limit) return NULL;
    cursor = (cursor + alignment - 1U) & ~(uintptr_t)(alignment - 1U);
    if (cursor > (uintptr_t)__heap_limit ||
        size > (size_t)((uintptr_t)__heap_limit - cursor)) return NULL;
    heap_cursor = cursor + size;
    return (void *)cursor;
}

static int mach_port_create(void) {
    for (uint32_t i = 0; i < PORT_LIMIT; ++i) {
        if (!ports[i].active) {
            ports[i].active = 1;
            ports[i].head = 0;
            ports[i].tail = 0;
            ports[i].count = 0;
            return (int)i + 1;
        }
    }
    return -1;
}

static int mach_msg_send(uint32_t port_id, const void *data, uint32_t length) {
    if (port_id == 0 || port_id > PORT_LIMIT || data == NULL || length > MESSAGE_BYTES) return -1;
    mach_port_t *port = &ports[port_id - 1U];
    if (!port->active || port->count == PORT_QUEUE_DEPTH) return -1;
    xbmb_message_t *message = &port->queue[port->tail];
    message->id = port_id;
    message->length = length;
    const uint8_t *source = (const uint8_t *)data;
    for (uint32_t i = 0; i < length; ++i) message->data[i] = source[i];
    port->tail = (uint8_t)((port->tail + 1U) % PORT_QUEUE_DEPTH);
    port->count++;
    return 0;
}

static int mach_msg_receive(uint32_t port_id, void *output, uint32_t capacity, uint32_t *received) {
    if (port_id == 0 || port_id > PORT_LIMIT || output == NULL || received == NULL) return -1;
    mach_port_t *port = &ports[port_id - 1U];
    if (!port->active || port->count == 0) return -1;
    xbmb_message_t *message = &port->queue[port->head];
    if (message->length > capacity) return -1;
    uint8_t *destination = (uint8_t *)output;
    for (uint32_t i = 0; i < message->length; ++i) destination[i] = message->data[i];
    *received = message->length;
    port->head = (uint8_t)((port->head + 1U) % PORT_QUEUE_DEPTH);
    port->count--;
    return 0;
}

static void memory_init(void) {
    heap_cursor = (uintptr_t)__heap_start;
}

static uint64_t timer_frequency(void) {
    uint64_t frequency;
    __asm__ volatile("mrs %0, cntfrq_el0" : "=r"(frequency));
    return frequency;
}

static void timer_arm(void) {
    uint64_t interval = timer_frequency() / 10U;
    if (interval == 0) interval = 1;
    __asm__ volatile("msr cntp_tval_el0, %0" :: "r"(interval));
    __asm__ volatile("msr cntp_ctl_el0, %0" :: "r"((uint64_t)1));
    __asm__ volatile("isb");
}

static void interrupt_controller_init(void) {
    GICD_CTLR = 0;
    GICC_CTLR = 0;
    GICC_PMR = 0xffU;
    GICD_ISENABLER0 = (1U << TIMER_IRQ_ID);
    GICD_CTLR = 1U;
    GICC_CTLR = 1U;
    __asm__ volatile("dsb sy\n isb");
}

void irq_handler(void) {
    uint32_t iar = GICC_IAR;
    uint32_t interrupt_id = iar & 0x3ffU;
    if (interrupt_id == 1023U) return;
    if (interrupt_id == TIMER_IRQ_ID) {
        timer_ticks++;
        timer_arm();
    }
    GICC_EOIR = iar;
    __asm__ volatile("dsb sy");
}

static void interrupts_enable(void) {
    __asm__ volatile("msr daifclr, #2\n isb");
}

void kernel_main(void) {
    (void)boot_stack;
    (void)boot_stack_top;
    uart_write("\n========================================\n");
    uart_write(" XBMB Kernel Core 0.3 - AArch64\n");
    uart_write(" Mach-inspired IPC / BSD-inspired ABI\n");
    uart_write("========================================\n");
    uart_write("[OK] Entered AArch64 kernel entry point\n");
    uart_write("[OK] EL1 exception vectors installed\n");

    memory_init();
    void *probe = kmalloc(128U, 16U);
    if (probe == NULL) panic("early heap initialization failed");
    uart_write("[OK] Early heap allocator online at ");
    uart_hex((uintptr_t)probe);
    uart_write("\n");

    int port = mach_port_create();
    static const char payload[] = "XBMB IPC self-test";
    char received[MESSAGE_BYTES];
    uint32_t received_length = 0;
    if (port < 0 || mach_msg_send((uint32_t)port, payload, sizeof(payload)) != 0 ||
        mach_msg_receive((uint32_t)port, received, sizeof(received), &received_length) != 0) {
        panic("Mach-style message port self-test failed");
    }
    if (received_length != sizeof(payload)) panic("IPC message length mismatch");
    for (uint32_t i = 0; i < received_length; ++i) {
        if (received[i] != payload[i]) panic("IPC message payload mismatch");
    }
    uart_write("[OK] Mach-style message ports and bounded queues online\n");

    interrupt_controller_init();
    timer_arm();
    uart_write("[OK] GICv2 CPU/distributor interfaces configured\n");
    uart_write("[OK] ARM generic physical timer armed at 10 Hz\n");
    interrupts_enable();
    uart_write("[OK] IRQ delivery enabled\n");

    uint64_t reported_ticks = 0;
    uart_write("[XBMB] Kernel core initialized; waiting for timer interrupts.\n");
    for (;;) {
        uint64_t current = timer_ticks;
        if (current >= reported_ticks + 10U) {
            reported_ticks = current;
            uart_write("[TIMER] 1-second heartbeat; ticks=");
            uart_hex(current);
            uart_write("\n");
        }
        __asm__ volatile("wfe");
    }
}
