package com.roadvision.repository;

import com.roadvision.entity.NotificationRead;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface NotificationReadRepository extends JpaRepository<NotificationRead, Long> {

    boolean existsByNotificationIdAndUserId(Long notificationId, Long userId);

    @Query("SELECT nr.notificationId FROM NotificationRead nr WHERE nr.userId = :userId AND nr.notificationId IN :notificationIds")
    List<Long> findReadNotificationIds(@Param("userId") Long userId, @Param("notificationIds") Collection<Long> notificationIds);
}
