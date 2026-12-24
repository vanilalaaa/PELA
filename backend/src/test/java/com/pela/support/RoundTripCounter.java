package com.pela.support;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.jdbc.datasource.DelegatingDataSource;

/**
 * Đếm số câu lệnh gửi tới DB. DB ở xa thì mỗi câu tốn một lượt đi về mạng (Supabase khoảng 200 ms), nên số câu lệnh
 * quyết định thời gian phản hồi (API-86). Một lô {@code batchUpdate} tính là một. Dùng bằng {@code @Import}.
 */
public class RoundTripCounter implements BeanPostProcessor {

    private final AtomicInteger statements = new AtomicInteger();

    public void reset() {
        statements.set(0);
    }

    public int count() {
        return statements.get();
    }

    @Override
    public Object postProcessAfterInitialization(Object bean, String beanName) {
        return bean instanceof DataSource ds && !(bean instanceof Counting) ? new Counting(ds) : bean;
    }

    private final class Counting extends DelegatingDataSource {

        Counting(DataSource target) {
            super(target);
        }

        @Override
        public Connection getConnection() throws SQLException {
            Connection target = super.getConnection();
            return (Connection) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] {Connection.class},
                    (proxy, method, args) -> {
                        if (method.getName().equals("prepareStatement") || method.getName().equals("createStatement")) {
                            statements.incrementAndGet();
                        }
                        try {
                            return method.invoke(target, args);
                        } catch (InvocationTargetException e) {
                            throw e.getCause();
                        }
                    });
        }
    }
}
