CROSS_COMPILE ?= aarch64-linux-gnu-
CC := $(CROSS_COMPILE)gcc
READELF := $(CROSS_COMPILE)readelf
OUT ?= build
CFLAGS := -Wall -Wextra -Werror -O2 -ffreestanding -fno-builtin -fno-stack-protector -fno-pic -fno-pie -fno-asynchronous-unwind-tables -mgeneral-regs-only -mstrict-align -mcpu=cortex-a57
ASFLAGS := $(CFLAGS)
LDFLAGS := -nostdlib -static -no-pie -Wl,-T,linker.ld -Wl,-Map,$(OUT)/xbmb.map -Wl,--build-id=none
OBJECTS := $(OUT)/boot.o $(OUT)/vectors.o $(OUT)/kernel.o

.PHONY: all clean
all: $(OUT)/xbmb.elf

$(OUT):
	mkdir -p $(OUT)

$(OUT)/boot.o: boot.S | $(OUT)
	$(CC) $(ASFLAGS) -c $< -o $@

$(OUT)/vectors.o: vectors.S | $(OUT)
	$(CC) $(ASFLAGS) -c $< -o $@

$(OUT)/kernel.o: kernel.c | $(OUT)
	$(CC) $(CFLAGS) -c $< -o $@

$(OUT)/xbmb.elf: $(OBJECTS) linker.ld
	$(CC) $(CFLAGS) $(LDFLAGS) $(OBJECTS) -o $@
	$(READELF) -h $@

clean:
	rm -rf $(OUT)
