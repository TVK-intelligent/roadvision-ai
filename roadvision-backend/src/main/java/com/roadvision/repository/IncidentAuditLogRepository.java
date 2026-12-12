package com.roadvision.repository;

import com.roadvision.entity.IncidentAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IncidentAuditLogRepository extends JpaRepository<IncidentAuditLog, Long> {

    @Query("SELECT l FROM IncidentAuditLog l LEFT JOIN FETCH l.actor WHERE l.incident.id = :incidentId ORDER BY l.createdAt DESC")
    List<IncidentAuditLog> findByIncidentIdWithActorOrderByCreatedAtDesc(@Param("incidentId") Long incidentId);
}
