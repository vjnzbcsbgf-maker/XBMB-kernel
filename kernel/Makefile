CROSS_COMPILE ?= aarch64-linux-gnu-
CC := $(CROSS_COMPILE)gcc
OUT ?= build
CFLAGS := -Wall -Wextra -O2 -ffreestanding -fno-builtin -fno-stack-protector -fno-pic -fno-pie -fno-asynchronous-unwind-tables -mcpu=cortex-a57
LDFLAGS := -nostdlib -static -no-pie -Wl,-T,linker.ld -Wl,-Map,$(OUT)/xbmb.map -Wl,--build-id=none
OBJECTS := $(OUT)/boot.o $(OUT)/kernel.o

.PHONY: all clean
all: $(OUT)/xbmb.elf

$(OUT):
	mkdir -p $(OUT)

$(OUT)/boot.o: boot.S | $(OUT)
	$(CC) $(CFLAGS) -c $< -o $@

$(OUT)/kernel.o: kernel.c | $(OUT)
	$(CC) $(CFLAGS) -c $< -o $@

$(OUT)/xbmb.elf: $(OBJECTS) linker.ld
	$(CC) $(CFLAGS) $(LDFLAGS) $(OBJECTS) -o $@
	$(CROSS_COMPILE)readelf -h $@

clean:
	rm -rf $(OUT)
