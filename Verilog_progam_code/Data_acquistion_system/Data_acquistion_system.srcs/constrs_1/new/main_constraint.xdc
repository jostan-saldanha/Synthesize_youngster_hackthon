# PSI_02 seven-channel DAQ, Anmaya Compact Board / Artix-7 XC7A15T-FTG256-1
# Package-pin assignments are from the Compact Board User Manual.
# PMOD signal roles follow the build guide's pin-finder: IO0/T2=SCL, IO1/R3=SDA.
set_property PACKAGE_PIN D13 [get_ports clk_24mhz]
set_property IOSTANDARD LVCMOS33 [get_ports clk_24mhz]
create_clock -period 41.667 -name clk_24mhz [get_ports clk_24mhz]

# PMOD J16: shared open-drain I2C, external USB-TTL UART TX, scan timing probe.
# Header pin 20 is 3.3 V and pin 19 is GND (board manual).
set_property PACKAGE_PIN T2 [get_ports i2c_scl]
set_property PACKAGE_PIN R3 [get_ports i2c_sda]
set_property PACKAGE_PIN T3 [get_ports uart_tx]
set_property PACKAGE_PIN T4 [get_ports scan_busy]
set_property IOSTANDARD LVCMOS33 [get_ports {i2c_scl i2c_sda uart_tx scan_busy}]
set_property PULLUP TRUE [get_ports {i2c_scl i2c_sda}]



# HD44780-compatible 16x2 LCD, 8-bit mode (integrated board peripheral).
set_property PACKAGE_PIN G4 [get_ports lcd_rs]
set_property PACKAGE_PIN H3 [get_ports lcd_rw]
set_property PACKAGE_PIN E1 [get_ports lcd_en]
set_property PACKAGE_PIN G2 [get_ports {lcd_data[0]}]
set_property PACKAGE_PIN G1 [get_ports {lcd_data[1]}]
set_property PACKAGE_PIN H5 [get_ports {lcd_data[2]}]
set_property PACKAGE_PIN H4 [get_ports {lcd_data[3]}]
set_property PACKAGE_PIN J5 [get_ports {lcd_data[4]}]
set_property PACKAGE_PIN J4 [get_ports {lcd_data[5]}]
set_property PACKAGE_PIN H2 [get_ports {lcd_data[6]}]
set_property PACKAGE_PIN H1 [get_ports {lcd_data[7]}]
set_property IOSTANDARD LVCMOS33 [get_ports {lcd_rs lcd_rw lcd_en lcd_data[*]}]

# Eight LED pins listed in the board manual (LED1 through LED8).
set_property PACKAGE_PIN D5  [get_ports {led[0]}]
set_property PACKAGE_PIN A3  [get_ports {led[1]}]
set_property PACKAGE_PIN B4  [get_ports {led[2]}]
set_property PACKAGE_PIN A4  [get_ports {led[3]}]
set_property PACKAGE_PIN E6  [get_ports {led[4]}]
set_property PACKAGE_PIN C13 [get_ports {led[5]}]
set_property PACKAGE_PIN C14 [get_ports {led[6]}]
set_property PACKAGE_PIN D14 [get_ports {led[7]}]
set_property IOSTANDARD LVCMOS33 [get_ports {led[*]}]


set_property CFGBVS VCCO [current_design]
set_property CONFIG_VOLTAGE 3.3 [current_design]
