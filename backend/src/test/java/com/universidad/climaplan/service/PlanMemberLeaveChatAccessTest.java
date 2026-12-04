package com.universidad.climaplan.service;

import com.universidad.climaplan.dto.PlanMessageRequest;
import com.universidad.climaplan.entity.EstadoPlan;
import com.universidad.climaplan.entity.EstadoUsuario;
import com.universidad.climaplan.entity.Plan;
import com.universidad.climaplan.entity.PlanMember;
import com.universidad.climaplan.entity.PlanMemberStatus;
import com.universidad.climaplan.entity.Rol;
import com.universidad.climaplan.entity.Usuario;
import com.universidad.climaplan.exception.RecursoNoEncontradoException;
import com.universidad.climaplan.repository.PlanMemberRepository;
import com.universidad.climaplan.repository.PlanMessageRepository;
import com.universidad.climaplan.repository.PlanRepository;
import com.universidad.climaplan.repository.UsuarioRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;

import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@DataJpaTest
@Import({PlanService.class, PlanMemberService.class, PlanMessageService.class})
class PlanMemberLeaveChatAccessTest {
    @Autowired private PlanMemberService memberService;
    @Autowired private PlanMessageService messageService;
    @Autowired private UsuarioRepository users;
    @Autowired private PlanRepository plans;
    @Autowired private PlanMemberRepository members;
    @Autowired private PlanMessageRepository messages;

    @Test
    void acceptedMemberLosesChatAccessAfterLeavingPlan() {
        Usuario owner = user("owner@example.com");
        Usuario member = user("member@example.com");
        Plan plan = plan(owner);
        PlanMember membership = new PlanMember();
        membership.setPlan(plan);
        membership.setUsuario(member);
        membership.setStatus(PlanMemberStatus.ACCEPTED);
        membership.setInvitedAt(LocalDateTime.now());
        members.saveAndFlush(membership);

        messageService.enviar(plan.getId(), new PlanMessageRequest("Hola"), member.getEmail());
        assertEquals(1, messageService.historial(plan.getId(), member.getEmail(), 0, 50).getTotalElements());

        memberService.abandonarPlan(plan.getId(), member.getEmail());
        members.flush();

        assertThrows(RecursoNoEncontradoException.class,
                () -> messageService.historial(plan.getId(), member.getEmail(), 0, 50));
        assertThrows(RecursoNoEncontradoException.class,
                () -> messageService.enviar(plan.getId(), new PlanMessageRequest("Sigo aquí"), member.getEmail()));
        assertEquals(1, messages.count());
        assertEquals(1, messageService.historial(plan.getId(), owner.getEmail(), 0, 50).getTotalElements());
    }

    private Usuario user(String email) {
        Usuario user = new Usuario();
        user.setNombre("Test");
        user.setEmail(email);
        user.setPasswordHash("hash");
        user.setEstado(EstadoUsuario.ACTIVO);
        user.setRol(Rol.ROLE_USER);
        return users.save(user);
    }

    private Plan plan(Usuario owner) {
        Plan plan = new Plan();
        plan.setUsuario(owner);
        plan.setTitulo("Plan");
        plan.setCiudad("Tuxtla");
        plan.setTipoActividad("Viaje");
        plan.setFecha(LocalDate.of(2026, 12, 1));
        plan.setEstado(EstadoPlan.PENDIENTE);
        return plans.save(plan);
    }
}
