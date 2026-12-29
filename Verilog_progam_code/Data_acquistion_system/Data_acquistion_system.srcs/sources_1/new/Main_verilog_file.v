`timescale 1ns / 1ps
// PSI_02: paired seven-input ADS1115 DAQ with hardware timestamps and CSV UART.
module psi02_daq #(
    parameter [6:0] ADS1115_ADDR_A = 7'h48,
    parameter [6:0] ADS1115_ADDR_B = 7'h49,
    // Standard fixed-address MCP4725 breakout default; override for another module address.
    parameter [6:0] MCP4725_ADDR   = 7'h60
) (
    input  wire       clk_24mhz,
    inout  wire       i2c_sda,
    inout  wire       i2c_scl,
    input  wire       uart_rx,
    output wire       uart_tx,
    output reg  [7:0] led = 8'h00,
    output wire       lcd_rs,
    output wire       lcd_rw,
    output wire       lcd_en,
    output wire [7:0] lcd_data
);
    reg scan_busy = 1'b0;
    // Clocked hardware timebase: packed decimal seconds.microseconds.
    reg [4:0] us_div = 0;
    reg [23:0] seconds_bcd = 0;
    reg [23:0] micros_bcd = 0;
    wire [47:0] time_bcd = {seconds_bcd, micros_bcd};
    function [23:0] bcd6_increment;
        input [23:0] value;
        integer digit;
        reg carry;
        reg [3:0] nibble;
        begin
            bcd6_increment = value;
            carry = 1'b1;
            for (digit=0; digit<6; digit=digit+1) begin
                nibble = value[digit*4 +: 4];
                if (carry) begin
                    if (nibble == 4'd9) bcd6_increment[digit*4 +: 4] = 4'd0;
                    else begin
                        bcd6_increment[digit*4 +: 4] = nibble + 1'b1;
                        carry = 1'b0;
                    end
                end
            end
        end
    endfunction
    always @(posedge clk_24mhz) begin
        if (us_div == 5'd23) begin
            us_div <= 0;
            if (micros_bcd == 24'h999999) begin
                micros_bcd <= 0;
                seconds_bcd <= bcd6_increment(seconds_bcd);
            end else micros_bcd <= bcd6_increment(micros_bcd);
        end else us_div <= us_div + 1'b1;
    end

    // Autonomous operation: scan every 10 ms and continuously log to UART.
    localparam RUN_ENABLE=1'b1, LOG_ENABLE=1'b1;
    reg dac_pending=1'b1;

    // Configurable voltage threshold (0 to 3.000 V, default 1.500 V = 1,500,000 uV).
    // Updated via UART RX command: "T<millivolts>\n" (e.g., "T1500\n", "T0\n", "T3000\n").
    reg [23:0] threshold_uv = 24'd1500000;
    reg [11:0] threshold_mv = 12'd1500;
    reg [6:0] threshold_channels=7'b0;
    reg [6:0] threshold_work=7'b0;
    reg [20:0] scan_timer=0;
    reg scan_tick=0, scan_overrun=0;
    localparam [20:0] scan_limit = 21'd239999;
    always @(posedge clk_24mhz) begin
        scan_tick <= 1'b0;
        if (scan_timer == scan_limit) begin
            scan_timer <= 0;
            scan_tick <= 1'b1;
        end else scan_timer <= scan_timer + 1'b1;
    end

    // One hardware I2C transaction engine is shared. Both ADS1115 conversions
    // overlap: configure A, configure B, wait once, then read A and B.
    localparam [3:0] ST_IDLE=0, ST_CFG_A=1, ST_W_CFG_A=2,
                     ST_CFG_B=3, ST_W_CFG_B=4, ST_CONVERT_WAIT=5,
                     ST_READ_A=6, ST_W_READ_A=7, ST_READ_B=8,
                     ST_W_READ_B=9, ST_QUEUE_A=10, ST_QUEUE_B=11,
                     ST_DAC=12, ST_W_DAC=13;
    reg [3:0] scheduler=ST_IDLE;
    reg [1:0] scan_round=0;
    reg [15:0] conversion_wait=0;
    localparam [15:0] CONVERSION_WAIT_TICKS=16'd38400; // 1.6 ms at 24 MHz
    reg [47:0] timestamp_a=0, timestamp_b=0;
    reg [15:0] raw_a=0, raw_b=0;
    reg error_a=0, error_b=0;
    reg [23:0] scan_number_bcd=0, active_scan_bcd=0;
    wire [3:0] channel_a={2'b00,scan_round};
    wire [3:0] channel_b=(scan_round==3) ? 4'd7 : (4'd4+{2'b00,scan_round});
    function [15:0] ads1115_config;
        input [1:0] mux;
        begin
            ads1115_config = {1'b1, (3'b100 + {1'b0,mux}), 3'b001,
                              1'b1, 3'b111, 5'b00011};
        end
    endfunction
    wire [15:0] config_word=ads1115_config(scan_round);

    reg [1:0] txn_write_len=0, txn_read_len=0;
    reg [6:0] txn_address=0;
    reg [23:0] txn_write_data=0;
    wire txn_start=(scheduler==ST_CFG_A || scheduler==ST_CFG_B ||
                    scheduler==ST_READ_A || scheduler==ST_READ_B || scheduler==ST_DAC);
    always @* begin
        txn_address=ADS1115_ADDR_A;
        txn_write_len=0;
        txn_read_len=0;
        txn_write_data=0;
        case (scheduler)
            ST_CFG_A: begin
                txn_address=ADS1115_ADDR_A; txn_write_len=3;
                txn_write_data={8'h01,config_word[15:8],config_word[7:0]};
            end
            ST_CFG_B: begin
                txn_address=ADS1115_ADDR_B; txn_write_len=3;
                txn_write_data={8'h01,config_word[15:8],config_word[7:0]};
            end
            ST_READ_A: begin
                txn_address=ADS1115_ADDR_A; txn_write_len=1; txn_read_len=2;
                txn_write_data={8'h00,16'h0000};
            end
            ST_READ_B: begin
                txn_address=ADS1115_ADDR_B; txn_write_len=1; txn_read_len=2;
                txn_write_data={8'h00,16'h0000};
            end
            ST_DAC: begin
                txn_address=MCP4725_ADDR; txn_write_len=2;
                txn_write_data={4'h0,4'h0, 8'h00,8'h00};
            end
            default: begin end
        endcase
    end
    wire txn_done, txn_nack;
    wire [15:0] txn_read_data;
    wire txn_busy;
    i2c_transaction_master bus (
        .clk(clk_24mhz), .start(txn_start), .address(txn_address),
        .write_len(txn_write_len), .write_data(txn_write_data), .read_len(txn_read_len),
        .done(txn_done), .nack(txn_nack), .busy(txn_busy), .read_data(txn_read_data),
        .sda(i2c_sda), .scl(i2c_scl)
    );

    // FIFO records: scan BCD(24), timestamp BCD(48), channel(4), raw(16), status(4).
    reg [95:0] fifo_mem [0:511];
    reg [8:0] fifo_wr=0, fifo_rd=0;
    reg [9:0] fifo_count=0;
    reg fifo_push=0, fifo_pop=0, fifo_overflow=0;
    reg [95:0] fifo_wdata=0;
    wire fifo_write_ok=fifo_push && ((fifo_count<10'd512) || fifo_pop);
    wire fifo_read_ok=fifo_pop && (fifo_count!=0);
    reg i2c_error_sticky=0;
    reg dac_nack_sticky=0;
    wire [23:0] uv_a=raw_a[15] ? 24'd0 : ({8'b0,raw_a[14:0]}*24'd125);
    wire [23:0] uv_b=raw_b[15] ? 24'd0 : ({8'b0,raw_b[14:0]}*24'd125);
    wire [2:0] status_a={(!error_a && !raw_a[15] && uv_a>threshold_uv),raw_a[15],error_a};
    wire [2:0] status_b={(channel_b!=7 && !error_b && !raw_b[15] && uv_b>threshold_uv),raw_b[15],error_b};
    always @(posedge clk_24mhz) begin
        if (fifo_write_ok) begin fifo_mem[fifo_wr]<=fifo_wdata; fifo_wr<=fifo_wr+1'b1; end
        else if (fifo_push) fifo_overflow<=1'b1;
        if (fifo_read_ok) fifo_rd<=fifo_rd+1'b1;
        case ({fifo_write_ok,fifo_read_ok})
            2'b10: fifo_count<=fifo_count+1'b1;
            2'b01: fifo_count<=fifo_count-1'b1;
            default: fifo_count<=fifo_count;
        endcase
    end

    // The scanner never retries inside a scan. NACK/error becomes a row status.
    always @(posedge clk_24mhz) begin
        fifo_push<=1'b0;
        fifo_wdata <= fifo_wdata;
        if (scan_tick && scan_busy) scan_overrun<=1'b1;
        case (scheduler)
            ST_IDLE: begin
                scan_busy<=1'b0;
                if (RUN_ENABLE && scan_tick) begin
                    scan_busy<=1'b1; scan_round<=0;
                    threshold_work<=7'b0;
                    scan_number_bcd<=bcd6_increment(scan_number_bcd);
                    active_scan_bcd<=bcd6_increment(scan_number_bcd);
                    error_a<=0; error_b<=0; raw_a<=0; raw_b<=0;
                    scheduler<=ST_CFG_A;
                end else if (dac_pending && scan_timer < 21'd230400) begin
                    scheduler<=ST_DAC;
                end
            end
            ST_CFG_A: scheduler<=ST_W_CFG_A;
            ST_W_CFG_A: if (txn_done) begin
                timestamp_a<=time_bcd; error_a<=txn_nack; raw_a<=0;
                if (txn_nack) i2c_error_sticky<=1'b1;
                scheduler<=ST_CFG_B;
            end
            ST_CFG_B: scheduler<=ST_W_CFG_B;
            ST_W_CFG_B: if (txn_done) begin
                timestamp_b<=time_bcd; error_b<=txn_nack; raw_b<=0;
                if (txn_nack) i2c_error_sticky<=1'b1;
                conversion_wait<=0; scheduler<=ST_CONVERT_WAIT;
            end
            ST_CONVERT_WAIT: begin
                if (conversion_wait==CONVERSION_WAIT_TICKS-1) begin
                    conversion_wait<=0;
                    if (error_a) scheduler<=ST_READ_B;
                    else scheduler<=ST_READ_A;
                end else conversion_wait<=conversion_wait+1'b1;
            end
            ST_READ_A: scheduler<=ST_W_READ_A;
            ST_W_READ_A: if (txn_done) begin
                raw_a<=txn_nack ? 16'd0 : txn_read_data;
                if (txn_nack) begin error_a<=1'b1; i2c_error_sticky<=1'b1; end
                if (error_b) scheduler<=ST_QUEUE_A;
                else scheduler<=ST_READ_B;
            end
            ST_READ_B: scheduler<=ST_W_READ_B;
            ST_W_READ_B: if (txn_done) begin
                raw_b<=txn_nack ? 16'd0 : txn_read_data;
                if (txn_nack) begin error_b<=1'b1; i2c_error_sticky<=1'b1; end
                scheduler<=ST_QUEUE_A;
            end
            ST_QUEUE_A: begin
                fifo_wdata<={active_scan_bcd,timestamp_a,channel_a,raw_a,1'b0,status_a};
                fifo_push<=1'b1;
                threshold_work[scan_round] <=
                    (!error_a && !raw_a[15] && uv_a > threshold_uv);
                scheduler<=ST_QUEUE_B;
            end
            ST_QUEUE_B: begin
                fifo_wdata<={active_scan_bcd,timestamp_b,channel_b,raw_b,1'b0,status_b};
                fifo_push<=1'b1;
                if (scan_round<3) threshold_work[scan_round+4] <=
                    (!error_b && !raw_b[15] && uv_b > threshold_uv);
                if (scan_round==3) begin
                    threshold_channels<=threshold_work;
                    scan_busy<=1'b0; scheduler<=ST_IDLE;
                end
                else begin scan_round<=scan_round+1'b1; scheduler<=ST_CFG_A; end
            end
            ST_DAC: scheduler<=ST_W_DAC;
            ST_W_DAC: if (txn_done) begin
                if (txn_nack) begin i2c_error_sticky<=1'b1; dac_nack_sticky<=1'b1; end
                dac_pending<=1'b0; scheduler<=ST_IDLE;
            end
            default: begin scheduler<=ST_IDLE; scan_busy<=1'b0; end
        endcase
    end

    // Voltage alarm LEDs: L1..L7 (led[0]..led[6]) map 1-to-1 to channels 0..6 over threshold.
    always @(posedge clk_24mhz) begin
        led[6:0] <= threshold_channels;
        led[7]   <= 1'b0;
    end
    wire [19:0] threshold_mv_bcd = bin_to_bcd5({4'b0, threshold_mv});
    lcd_ui lcd_display (
        .clk(clk_24mhz), .channel_alarm(threshold_channels),
        .thr_ones(threshold_mv_bcd[15:12]),
        .thr_tenths(threshold_mv_bcd[11:8]),
        .thr_hundredths(threshold_mv_bcd[7:4]),
        .lcd_rs(lcd_rs), .lcd_rw(lcd_rw), .lcd_en(lcd_en), .lcd_data(lcd_data)
    );

    // CSV output: 41 bytes/record, CRLF included; status is 0..7 bit-coded.
    function [19:0] bin_to_bcd5;
        input [15:0] value;
        reg [35:0] work;
        integer i;
        begin
            work=0; work[15:0]=value;
            for(i=0;i<16;i=i+1) begin
                if(work[19:16]>=5) work[19:16]=work[19:16]+3;
                if(work[23:20]>=5) work[23:20]=work[23:20]+3;
                if(work[27:24]>=5) work[27:24]=work[27:24]+3;
                if(work[31:28]>=5) work[31:28]=work[31:28]+3;
                if(work[35:32]>=5) work[35:32]=work[35:32]+3;
                work=work<<1;
            end
            bin_to_bcd5=work[35:16];
        end
    endfunction
    function [27:0] bin_to_bcd7;
        input [23:0] value;
        reg [51:0] work;
        integer i;
        begin
            work=0; work[23:0]=value;
            for(i=0;i<24;i=i+1) begin
                if(work[27:24]>=5) work[27:24]=work[27:24]+3;
                if(work[31:28]>=5) work[31:28]=work[31:28]+3;
                if(work[35:32]>=5) work[35:32]=work[35:32]+3;
                if(work[39:36]>=5) work[39:36]=work[39:36]+3;
                if(work[43:40]>=5) work[43:40]=work[43:40]+3;
                if(work[47:44]>=5) work[47:44]=work[47:44]+3;
                if(work[51:48]>=5) work[51:48]=work[51:48]+3;
                work=work<<1;
            end
            bin_to_bcd7=work[51:24];
        end
    endfunction
    function [3:0] bcd6_at;
        input [23:0] value;
        input [2:0] position;
        begin case(position) 0:bcd6_at=value[23:20]; 1:bcd6_at=value[19:16]; 2:bcd6_at=value[15:12]; 3:bcd6_at=value[11:8]; 4:bcd6_at=value[7:4]; default:bcd6_at=value[3:0]; endcase end
    endfunction
    function [3:0] bcd5_at;
        input [19:0] value;
        input [2:0] position;
        begin case(position) 0:bcd5_at=value[19:16]; 1:bcd5_at=value[15:12]; 2:bcd5_at=value[11:8]; 3:bcd5_at=value[7:4]; default:bcd5_at=value[3:0]; endcase end
    endfunction
    reg [95:0] log_record=0;
    reg [5:0] log_index=0;
    reg [2:0] log_state=0;
    reg [1:0] log_debug=2; // 2=boot banner, 1=I2C NACK preamble, 0=CSV
    reg boot_pending=1;
    reg dac_nack_reported=0;
    reg uart_start=0;
    reg [7:0] uart_data=0;
    wire uart_busy, uart_done;
    wire [15:0] log_code=log_record[19] ? 16'd0 : log_record[19:4];
    wire [23:0] log_uv={8'b0,log_code}*24'd125;
    wire [19:0] log_code_bcd=bin_to_bcd5(log_code);
    wire [27:0] log_uv_bcd=bin_to_bcd7(log_uv);
    reg [7:0] csv_byte;
    always @* begin
        csv_byte=8'h20;
        if (log_debug==2) begin
            case(log_index)
                0:csv_byte="F"; 1:csv_byte="P"; 2:csv_byte="G"; 3:csv_byte="A";
                4:csv_byte=" "; 5:csv_byte="U"; 6:csv_byte="A"; 7:csv_byte="R";
                8:csv_byte="T"; 9:csv_byte=" "; 10:csv_byte="R"; 11:csv_byte="E";
                12:csv_byte="A"; 13:csv_byte="D"; 14:csv_byte="Y";
                15:csv_byte=8'h0D; 16:csv_byte=8'h0A;
                default:csv_byte=8'h20;
            endcase
        end else if (log_debug==3) begin
            case(log_index)
                0:csv_byte="N"; 1:csv_byte="A"; 2:csv_byte="C"; 3:csv_byte="K";
                4:csv_byte=" "; 5:csv_byte="0"; 6:csv_byte="x"; 7:csv_byte="6"; 8:csv_byte="0";
                9:csv_byte=" "; 10:csv_byte="D"; 11:csv_byte="A"; 12:csv_byte="C";
                13:csv_byte=8'h0D; 14:csv_byte=8'h0A; default:csv_byte=8'h20;
            endcase
        end else if (log_debug==1) begin
            case(log_index)
                0:csv_byte="N"; 1:csv_byte="A"; 2:csv_byte="C"; 3:csv_byte="K";
                4:csv_byte=" "; 5:csv_byte="0"; 6:csv_byte="x"; 7:csv_byte="4";
                8:csv_byte=(log_record[23:20]<=4'd3) ? "8" : "9";
                9:csv_byte=" "; 10:csv_byte="C"; 11:csv_byte="H";
                12:csv_byte=8'h30+log_record[23:20];
                13:csv_byte=8'h0D; 14:csv_byte=8'h0A;
                default:csv_byte=8'h20;
            endcase
        end else begin
            case(log_index)
                0,1,2,3,4,5: csv_byte=8'h30+bcd6_at(log_record[95:72],log_index[2:0]);
                6: csv_byte=8'h2C;
                7,8,9,10,11,12: csv_byte=8'h30+bcd6_at(log_record[71:48],log_index-7);
                13: csv_byte=8'h2E;
                14,15,16,17,18,19: csv_byte=8'h30+bcd6_at(log_record[47:24],log_index-14);
                20: csv_byte=8'h2C;
                21: csv_byte=8'h30+log_record[23:20];
                22: csv_byte=8'h2C;
                23,24,25,26,27: csv_byte=8'h30+bcd5_at(log_code_bcd,log_index-23);
                28: csv_byte=8'h2C;
                29: csv_byte=8'h30+log_uv_bcd[27:24];
                30: csv_byte=8'h2E;
                31: csv_byte=8'h30+log_uv_bcd[23:20];
                32: csv_byte=8'h30+log_uv_bcd[19:16];
                33: csv_byte=8'h30+log_uv_bcd[15:12];
                34: csv_byte=8'h30+log_uv_bcd[11:8];
                35: csv_byte=8'h30+log_uv_bcd[7:4];
                36: csv_byte=8'h30+log_uv_bcd[3:0];
                37: csv_byte=8'h2C;
                38: csv_byte=8'h30+log_record[2:0];
                39: csv_byte=8'h0D;
                40: csv_byte=8'h0A;
                default: csv_byte=8'h20;
            endcase
        end
    end
    always @(posedge clk_24mhz) begin
        fifo_pop<=1'b0;
        uart_start<=1'b0;
        case(log_state)
            0: begin
                if (boot_pending) begin
                    boot_pending<=1'b0; log_debug<=2; log_index<=0; log_state<=3;
                end else if (dac_nack_sticky && !dac_nack_reported) begin
                    dac_nack_reported<=1'b1; log_debug<=3; log_index<=0; log_state<=3;
                end else if (LOG_ENABLE && fifo_count!=0) begin
                    log_record<=fifo_mem[fifo_rd]; fifo_pop<=1'b1; log_index<=0;
                    if (fifo_mem[fifo_rd][0]) begin log_debug<=1; log_state<=3; end
                    else begin log_debug<=0; log_state<=1; end
                end
            end
            1: if(!uart_busy) begin
                uart_data<=csv_byte; uart_start<=1'b1; log_state<=2;
            end
            2: if(uart_done) begin
                if(log_index==40) log_state<=0;
                else begin log_index<=log_index+1'b1; log_state<=1; end
            end
            3: if(!uart_busy) begin
                uart_data<=csv_byte; uart_start<=1'b1; log_state<=4;
            end
            4: if(uart_done) begin
                if ((log_debug==2 && log_index==16) || ((log_debug==1 || log_debug==3) && log_index==14)) begin
                    log_index<=0;
                    if (log_debug==2) begin log_debug<=0; log_state<=0; end
                    else if (log_debug==1) begin log_debug<=0; log_state<=1; end
                    else begin log_debug<=0; log_state<=0; end
                end else begin log_index<=log_index+1'b1; log_state<=3; end
            end
            default: log_state<=0;
        endcase
    end
    uart_tx #(.CLKS_PER_BIT(26)) serial_out(
        .clk(clk_24mhz),.start(uart_start),.data(uart_data),.tx(uart_tx),.busy(uart_busy),.done(uart_done)
    );

    // UART RX for PC-controlled voltage threshold: "T<millivolts>\n" (0..3000 mV).
    wire [7:0] rx_byte;
    wire rx_valid;
    uart_rx #(.CLKS_PER_BIT(26)) serial_in(
        .clk(clk_24mhz), .rx(uart_rx), .data(rx_byte), .valid(rx_valid)
    );
    localparam [0:0] RX_CMD_IDLE = 1'b0, RX_CMD_DIGITS = 1'b1;
    reg rx_cmd_state = RX_CMD_IDLE;
    reg [15:0] rx_mv_acc = 16'd0;
    reg rx_has_digit = 1'b0;
    wire [11:0] rx_mv_clamped = (rx_mv_acc > 16'd3000) ? 12'd3000 : rx_mv_acc[11:0];
    always @(posedge clk_24mhz) begin
        if (rx_valid) begin
            if (rx_byte == "T" || rx_byte == "t") begin
                rx_cmd_state <= RX_CMD_DIGITS;
                rx_mv_acc <= 16'd0;
                rx_has_digit <= 1'b0;
            end else if (rx_cmd_state == RX_CMD_DIGITS) begin
                if (rx_byte >= "0" && rx_byte <= "9") begin
                    rx_has_digit <= 1'b1;
                    if (rx_mv_acc <= 16'd3000) begin
                        rx_mv_acc <= (rx_mv_acc * 16'd10) + {12'd0, rx_byte[3:0]};
                    end
                end else if ((rx_byte == 8'h0A || rx_byte == 8'h0D) && rx_has_digit) begin
                    threshold_mv <= rx_mv_clamped;
                    threshold_uv <= {12'd0, rx_mv_clamped} * 24'd1000;
                    rx_cmd_state <= RX_CMD_IDLE;
                end else begin
                    rx_cmd_state <= RX_CMD_IDLE;
                end
            end
        end
    end
endmodule

// Byte-level I2C transaction engine. Open-drain only; no FPGA-driven logic high.
module i2c_transaction_master (
    input wire clk,
    input wire start,
    input wire [6:0] address,
    input wire [1:0] write_len,
    input wire [23:0] write_data,
    input wire [1:0] read_len,
    output reg done=0,
    output reg nack=0,
    output wire busy,
    output reg [15:0] read_data=0,
    inout wire sda,
    inout wire scl
);
    localparam [3:0] I_IDLE=0,I_START=1,I_TX=2,I_ACK=3,I_RESTART=4,
                     I_RX=5,I_MACK=6,I_STOP=7,I_RECOVER=8;
    reg [3:0] state=I_IDLE;
    reg [1:0] phase=0, stage=0, tx_index=0, rx_index=0;
    reg [2:0] bit_index=7;
    reg [3:0] recover_count=0;
    reg [3:0] div=0;
    reg sda_low=0,scl_low=0;
    reg [6:0] addr_hold=0;
    reg [1:0] tx_len_hold=0,rx_len_hold=0;
    reg [23:0] tx_hold=0;
    reg [7:0] tx_byte=0,rx_shift=0;
    wire sda_in=sda;
    wire i2c_ce=(div==4'd14);
    wire [7:0] rx_next={rx_shift[6:0],sda_in};
    assign sda=sda_low ? 1'b0 : 1'bz;
    assign scl=scl_low ? 1'b0 : 1'bz;
    assign busy=(state!=I_IDLE);
    always @(posedge clk) begin
        done<=1'b0;
        if(i2c_ce) div<=0; else div<=div+1'b1;
        if(state==I_IDLE) begin
            sda_low<=0; scl_low<=0;
            if(start) begin
                addr_hold<=address; tx_len_hold<=write_len; rx_len_hold<=read_len;
                tx_hold<=write_data; tx_index<=0; rx_index<=0; stage<=0;
                bit_index<=7; phase<=0; nack<=0; read_data<=0;
                if(!sda_in) begin nack<=1; recover_count<=0; state<=I_RECOVER; end
                else state<=I_START;
            end
        end else if(i2c_ce) begin
            case(state)
                I_START: begin
                    case(phase)
                        0: begin sda_low<=0; scl_low<=0; phase<=1; end
                        1: begin sda_low<=0; scl_low<=0; phase<=2; end
                        2: begin sda_low<=1; scl_low<=0; phase<=3; end
                        default: begin
                            scl_low<=1; tx_byte<={addr_hold,1'b0}; stage<=0;
                            bit_index<=7; phase<=0; state<=I_TX;
                        end
                    endcase
                end
                I_TX: begin
                    case(phase)
                        0: begin scl_low<=1; sda_low<=~tx_byte[bit_index]; phase<=1; end
                        1: phase<=2;
                        2: begin scl_low<=0; phase<=3; end
                        default: begin
                            scl_low<=1; phase<=0;
                            if(bit_index==0) state<=I_ACK;
                            else bit_index<=bit_index-1'b1;
                        end
                    endcase
                end
                I_ACK: begin
                    case(phase)
                        0: begin scl_low<=1; sda_low<=0; phase<=1; end
                        1: phase<=2;
                        2: begin scl_low<=0; phase<=3; end
                        default: begin
                            scl_low<=1; phase<=0;
                            if(sda_in) begin nack<=1; state<=I_STOP; end
                            else if(stage==0) begin
                                if(tx_len_hold!=0) begin
                                    stage<=1; tx_index<=0; tx_byte<=tx_hold[23:16];
                                    bit_index<=7; state<=I_TX;
                                end else if(rx_len_hold!=0) state<=I_RESTART;
                                else state<=I_STOP;
                            end else if(stage==1) begin
                                if(tx_index+1'b1<tx_len_hold) begin
                                    tx_index<=tx_index+1'b1;
                                    tx_byte<=tx_hold[23-((tx_index+1'b1)*8) -: 8];
                                    bit_index<=7; state<=I_TX;
                                end else if(rx_len_hold!=0) state<=I_RESTART;
                                else state<=I_STOP;
                            end else begin
                                rx_index<=0; bit_index<=7; rx_shift<=0; state<=I_RX;
                            end
                        end
                    endcase
                end
                I_RESTART: begin
                    case(phase)
                        0: begin scl_low<=1; sda_low<=0; phase<=1; end
                        1: begin scl_low<=0; sda_low<=0; phase<=2; end
                        2: begin scl_low<=0; sda_low<=1; phase<=3; end
                        default: begin
                            scl_low<=1; stage<=2; tx_byte<={addr_hold,1'b1};
                            bit_index<=7; phase<=0; state<=I_TX;
                        end
                    endcase
                end
                I_RX: begin
                    case(phase)
                        0: begin scl_low<=1; sda_low<=0; phase<=1; end
                        1: phase<=2;
                        2: begin scl_low<=0; phase<=3; end
                        default: begin
                            scl_low<=1; phase<=0; rx_shift<=rx_next;
                            if(bit_index==0) begin
                                if(rx_index==0) read_data[15:8]<=rx_next;
                                else read_data[7:0]<=rx_next;
                                state<=I_MACK;
                            end else bit_index<=bit_index-1'b1;
                        end
                    endcase
                end
                I_MACK: begin
                    case(phase)
                        0: begin scl_low<=1; sda_low<=((rx_index+1'b1)<rx_len_hold); phase<=1; end
                        1: phase<=2;
                        2: begin scl_low<=0; phase<=3; end
                        default: begin
                            scl_low<=1; sda_low<=0; phase<=0;
                            if((rx_index+1'b1)<rx_len_hold) begin
                                rx_index<=rx_index+1'b1; bit_index<=7; rx_shift<=0; state<=I_RX;
                            end else state<=I_STOP;
                        end
                    endcase
                end
                I_RECOVER: begin
                    case(phase)
                        0: begin scl_low<=1; sda_low<=0; phase<=1; end
                        1: phase<=2;
                        2: begin scl_low<=0; phase<=3; end
                        default: begin
                            scl_low<=1; phase<=0;
                            if(recover_count==8) begin state<=I_STOP; phase<=0; end
                            else recover_count<=recover_count+1'b1;
                        end
                    endcase
                end
                I_STOP: begin
                    case(phase)
                        0: begin scl_low<=1; sda_low<=1; phase<=1; end
                        1: begin scl_low<=0; sda_low<=1; phase<=2; end
                        2: begin scl_low<=0; sda_low<=1; phase<=3; end
                        default: begin
                            scl_low<=0; sda_low<=0; done<=1; phase<=0; state<=I_IDLE;
                        end
                    endcase
                end
                default: begin state<=I_IDLE; sda_low<=0; scl_low<=0; end
            endcase
        end
    end
endmodule

// HD44780-compatible 16x2 LCD: 8-bit write-only interface, 24 MHz clock.
// Displays the configurable alert threshold (0.00V-3.00V) and comma-separated list
// of over-threshold channels (0..6), refreshing whenever alarm mask or threshold changes.
module lcd_ui (
    input wire clk,
    input wire [6:0] channel_alarm,
    input wire [3:0] thr_ones,
    input wire [3:0] thr_tenths,
    input wire [3:0] thr_hundredths,
    output reg lcd_rs = 1'b0,
    output wire lcd_rw,
    output reg lcd_en = 1'b0,
    output reg [7:0] lcd_data = 8'h00
);
    assign lcd_rw = 1'b0;
    localparam S_POWER=0, S_INIT=1, S_CLEAR=2, S_LINE1_ADDR=3,
               S_LINE1=4, S_LINE2_ADDR=5, S_LINE2=6, S_HOLD=7;
    reg [2:0] state=S_POWER;
    reg [1:0] init_index=0, phase=0;
    reg [4:0] char_index=0;
    reg [15:0] timer=0;
    reg [25:0] power_timer=0;
    reg [6:0] shown_alarm=7'b1111111;
    reg [11:0] shown_thr=12'hFFF;
    reg [7:0] tx_byte=0;
    reg tx_rs=0;

    function [7:0] lcd_char;
        input [6:0] alarm_mask;
        input [3:0] d_ones;
        input [3:0] d_tenths;
        input [3:0] d_hundredths;
        input [4:0] pos;
        input second_line;
        integer channel;
        integer cursor;
        begin
            lcd_char=8'h20;
            if (!second_line) begin
                case (pos)
                    0:lcd_char="A"; 1:lcd_char="B"; 2:lcd_char="O"; 3:lcd_char="V";
                    4:lcd_char="E"; 5:lcd_char=" "; 6:lcd_char=8'h30+d_ones; 7:lcd_char=".";
                    8:lcd_char=8'h30+d_tenths; 9:lcd_char=8'h30+d_hundredths; 10:lcd_char="V";
                    11:lcd_char=" "; 12:lcd_char="C"; 13:lcd_char="H"; 14:lcd_char=":";
                endcase
            end else if (alarm_mask==0) begin
                case (pos)
                    0:lcd_char="N"; 1:lcd_char="O"; 2:lcd_char="N"; 3:lcd_char="E";
                endcase
            end else begin
                if (pos==0) lcd_char="C";
                else if (pos==1) lcd_char="H";
                else if (pos==2) lcd_char=":";
                cursor=3;
                for (channel=0; channel<7; channel=channel+1) begin
                    if (alarm_mask[channel]) begin
                        if (pos==cursor) lcd_char=8'h30+channel;
                        cursor=cursor+1;
                        if (channel<6 && |(alarm_mask >> (channel+1))) begin
                            if (pos==cursor) lcd_char=",";
                            cursor=cursor+1;
                        end
                    end
                end
            end
        end
    endfunction

    always @* begin
        tx_byte=8'h00;
        tx_rs=1'b0;
        case (state)
            S_INIT: begin
                case (init_index)
                    0:tx_byte=8'h38; 1:tx_byte=8'h0C;
                    2:tx_byte=8'h06; default:tx_byte=8'h01;
                endcase
            end
            S_CLEAR:tx_byte=8'h01;
            S_LINE1_ADDR:tx_byte=8'h80;
            S_LINE1:begin tx_byte=lcd_char(channel_alarm,thr_ones,thr_tenths,thr_hundredths,char_index,1'b0); tx_rs=1'b1; end
            S_LINE2_ADDR:tx_byte=8'hC0;
            S_LINE2:begin tx_byte=lcd_char(channel_alarm,thr_ones,thr_tenths,thr_hundredths,char_index,1'b1); tx_rs=1'b1; end
            default:begin tx_byte=8'h00; tx_rs=1'b0; end
        endcase
    end

    always @(posedge clk) begin
        case (state)
            S_POWER: begin
                if (power_timer==26'd959999) begin
                    power_timer<=0; state<=S_INIT; init_index<=0;
                end else power_timer<=power_timer+1'b1;
            end
            S_INIT,S_CLEAR,S_LINE1_ADDR,S_LINE1,S_LINE2_ADDR,S_LINE2: begin
                if (phase==0) begin
                    lcd_data<=tx_byte; lcd_rs<=tx_rs; lcd_en<=0;
                    if (timer==23) begin timer<=0; phase<=1; end
                    else timer<=timer+1'b1;
                end else if (phase==1) begin
                    lcd_en<=1;
                    if (timer==23) begin timer<=0; phase<=2; end
                    else timer<=timer+1'b1;
                end else if (phase==2) begin
                    lcd_en<=0;
                    if (timer==23) begin timer<=0; phase<=3; end
                    else timer<=timer+1'b1;
                end else if (timer == ((state==S_CLEAR || (state==S_INIT && init_index==3)) ? 16'd39999 : 16'd1199)) begin
                    timer<=0; phase<=0;
                    case (state)
                        S_INIT:if (init_index==3) state<=S_CLEAR; else init_index<=init_index+1'b1;
                        S_CLEAR:state<=S_LINE1_ADDR;
                        S_LINE1_ADDR:begin state<=S_LINE1; char_index<=0; end
                        S_LINE1:if (char_index==15) state<=S_LINE2_ADDR; else char_index<=char_index+1'b1;
                        S_LINE2_ADDR:begin state<=S_LINE2; char_index<=0; end
                        S_LINE2:if (char_index==15) begin
                            state<=S_HOLD; shown_alarm<=channel_alarm;
                            shown_thr<={thr_ones,thr_tenths,thr_hundredths};
                        end else char_index<=char_index+1'b1;
                        default:state<=S_HOLD;
                    endcase
                end else timer<=timer+1'b1;
            end
            S_HOLD: if (channel_alarm!=shown_alarm || {thr_ones,thr_tenths,thr_hundredths}!=shown_thr) state<=S_LINE1_ADDR;
            default:state<=S_POWER;
        endcase
    end
endmodule

module uart_tx #(parameter integer CLKS_PER_BIT = 26) (
    input wire clk,
    input wire start,
    input wire [7:0] data,
    output reg tx = 1'b1,
    output reg busy = 1'b0,
    output reg done = 1'b0
);
    localparam [1:0] UART_IDLE=0, UART_START=1, UART_DATA=2, UART_STOP=3;
    reg [1:0] state = UART_IDLE;
    reg [7:0] shift = 0;
    reg [2:0] data_bit = 0;
    reg [7:0] baud_count = 0;
    always @(posedge clk) begin
        done <= 1'b0;
        if (state==UART_IDLE) begin
            tx <= 1'b1;
            busy <= 1'b0;
            if (start) begin
                shift <= data;
                tx <= 1'b0;
                baud_count <= 0;
                state <= UART_START;
                busy <= 1'b1;
            end
        end else if (baud_count==CLKS_PER_BIT-1) begin
            baud_count <= 0;
            case (state)
                UART_START: begin
                    tx <= shift[0];
                    data_bit <= 0;
                    state <= UART_DATA;
                end
                UART_DATA: begin
                    if (data_bit==3'd7) begin
                        tx <= 1'b1;
                        state <= UART_STOP;
                    end else begin
                        shift <= {1'b0,shift[7:1]};
                        tx <= shift[1];
                        data_bit <= data_bit+1'b1;
                    end
                end
                UART_STOP: begin
                    tx <= 1'b1;
                    busy <= 1'b0;
                    done <= 1'b1;
                    state <= UART_IDLE;
                end
                default: begin
                    tx <= 1'b1;
                    busy <= 1'b0;
                    state <= UART_IDLE;
                end
            endcase
        end else baud_count <= baud_count+1'b1;
    end
endmodule

module uart_rx #(parameter integer CLKS_PER_BIT = 26) (
    input wire clk,
    input wire rx,
    output reg [7:0] data = 8'h00,
    output reg valid = 1'b0
);
    localparam [1:0] RX_IDLE=0, RX_START=1, RX_DATA=2, RX_STOP=3;
    reg [1:0] state = RX_IDLE;
    reg rx_sync1 = 1'b1, rx_sync2 = 1'b1;
    reg [7:0] shift = 8'h00;
    reg [2:0] bit_index = 3'd0;
    reg [7:0] baud_count = 8'd0;

    always @(posedge clk) begin
        rx_sync1 <= rx;
        rx_sync2 <= rx_sync1;
        valid <= 1'b0;

        case (state)
            RX_IDLE: begin
                baud_count <= 8'd0;
                bit_index <= 3'd0;
                if (!rx_sync2) begin
                    state <= RX_START;
                end
            end
            RX_START: begin
                if (baud_count == (CLKS_PER_BIT / 2) - 1) begin
                    if (!rx_sync2) begin
                        baud_count <= 8'd0;
                        state <= RX_DATA;
                    end else begin
                        state <= RX_IDLE;
                    end
                end else begin
                    baud_count <= baud_count + 1'b1;
                end
            end
            RX_DATA: begin
                if (baud_count == CLKS_PER_BIT - 1) begin
                    baud_count <= 8'd0;
                    shift[bit_index] <= rx_sync2;
                    if (bit_index == 3'd7) begin
                        state <= RX_STOP;
                    end else begin
                        bit_index <= bit_index + 1'b1;
                    end
                end else begin
                    baud_count <= baud_count + 1'b1;
                end
            end
            RX_STOP: begin
                if (baud_count == CLKS_PER_BIT - 1) begin
                    if (rx_sync2) begin
                        data <= shift;
                        valid <= 1'b1;
                    end
                    state <= RX_IDLE;
                end else begin
                    baud_count <= baud_count + 1'b1;
                end
            end
            default: state <= RX_IDLE;
        endcase
    end
endmodule
