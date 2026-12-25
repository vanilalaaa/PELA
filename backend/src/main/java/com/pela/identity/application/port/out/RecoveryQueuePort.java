package com.pela.identity.application.port.out;

/** Chạy việc cấp và gửi mã khôi phục ở nền, để thời gian trả lời không phụ thuộc email có tài khoản hay không. */
public interface RecoveryQueuePort {

    /** @return false khi hàng đợi đầy, việc không được nhận */
    boolean submit(Runnable task);
}
