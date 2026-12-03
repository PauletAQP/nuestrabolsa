#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token, vec, Address, Env, String,
};

const DEPOSITO_INICIAL: i128 = 100;

struct Entorno<'a> {
    env: Env,
    contrato: BolsaFondoClient<'a>,
    token: token::Client<'a>,
    admin: Address,
    aportante: Address,
    r1: Address,
    r2: Address,
    r3: Address,
    destino: Address,
}

fn id(env: &Env, texto: &str) -> String {
    String::from_str(env, texto)
}

/// Contrato inicializado, token SOLES de prueba, bolsa "b1" con 3 responsables y S/ 100 depositados.
fn preparar<'a>() -> Entorno<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|li| li.timestamp = 1_000_000);

    let emisor = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(emisor);
    let token_admin = token::StellarAssetClient::new(&env, &sac.address());
    let token = token::Client::new(&env, &sac.address());

    let contrato = BolsaFondoClient::new(&env, &env.register(BolsaFondo, ()));
    let admin = Address::generate(&env);
    let aportante = Address::generate(&env);
    let (r1, r2, r3) = (Address::generate(&env), Address::generate(&env), Address::generate(&env));
    let destino = Address::generate(&env);

    token_admin.mint(&aportante, &1_000);
    contrato.init(&admin, &sac.address());
    contrato.crear_bolsa(&id(&env, "b1"), &vec![&env, r1.clone(), r2.clone(), r3.clone()]);
    contrato.depositar(&id(&env, "b1"), &aportante, &DEPOSITO_INICIAL);

    Entorno { env, contrato, token, admin, aportante, r1, r2, r3, destino }
}

fn proponer(e: &Entorno, pago: &str, monto: i128) {
    e.contrato.proponer(&id(&e.env, "b1"), &id(&e.env, pago), &e.r1, &e.destino, &monto, &7);
}

#[test]
fn flujo_feliz_con_tres_aprobaciones() {
    let e = preparar();
    let (b, p) = (id(&e.env, "b1"), id(&e.env, "p1"));

    proponer(&e, "p1", 30);
    assert_eq!(e.contrato.pago(&b, &p).estado, Estado::Pendiente);
    assert_eq!(e.contrato.reservado(&b), 30);

    e.contrato.aprobar(&b, &p, &e.r2);
    assert_eq!(e.contrato.pago(&b, &p).estado, Estado::Pendiente);
    assert_eq!(e.token.balance(&e.destino), 0, "con 2 aprobaciones todavía no se paga");

    e.contrato.aprobar(&b, &p, &e.r3);
    let pago = e.contrato.pago(&b, &p);
    assert_eq!(pago.estado, Estado::Pagado);
    assert_eq!(pago.aprobaciones.len(), 3);
    assert_eq!(e.token.balance(&e.destino), 30);
    assert_eq!(e.contrato.saldo(&b), 70);
    assert_eq!(e.contrato.reservado(&b), 0);
    assert_eq!(e.token.balance(&e.contrato.address), 70);
    assert_eq!(e.token.balance(&e.aportante), 900);
}

#[test]
fn rechazo_libera_lo_reservado() {
    let e = preparar();
    let (b, p) = (id(&e.env, "b1"), id(&e.env, "p1"));
    proponer(&e, "p1", 30);

    e.contrato.rechazar(&b, &p, &e.r2);

    assert_eq!(e.contrato.pago(&b, &p).estado, Estado::Rechazado);
    assert_eq!(e.contrato.reservado(&b), 0);
    assert_eq!(e.contrato.saldo(&b), 100);
    assert_eq!(e.token.balance(&e.destino), 0);
    // Un pago rechazado ya no se puede aprobar.
    assert_eq!(e.contrato.try_aprobar(&b, &p, &e.r3), Err(Ok(Error::PagoNoPendiente)));
}

#[test]
fn vencimiento_libera_lo_reservado() {
    let e = preparar();
    let (b, p) = (id(&e.env, "b1"), id(&e.env, "p1"));
    proponer(&e, "p1", 30);
    let vence = e.contrato.pago(&b, &p).vence;
    assert_eq!(vence, 1_000_000 + 7 * 86_400);

    // Antes del plazo no se puede marcar como vencido.
    assert_eq!(e.contrato.try_marcar_vencido(&b, &p), Err(Ok(Error::AunNoVence)));

    e.env.ledger().with_mut(|li| li.timestamp = vence);
    // Vencido: ya no se puede aprobar, aunque siga "Pendiente" hasta que alguien lo marque.
    assert_eq!(e.contrato.try_aprobar(&b, &p, &e.r2), Err(Ok(Error::PagoVencido)));

    e.contrato.marcar_vencido(&b, &p);
    assert_eq!(e.contrato.pago(&b, &p).estado, Estado::Vencido);
    assert_eq!(e.contrato.reservado(&b), 0);
    assert_eq!(e.contrato.saldo(&b), 100);
    assert_eq!(e.contrato.try_marcar_vencido(&b, &p), Err(Ok(Error::PagoNoPendiente)));
}

#[test]
fn la_misma_persona_no_aprueba_dos_veces() {
    let e = preparar();
    let (b, p) = (id(&e.env, "b1"), id(&e.env, "p1"));
    proponer(&e, "p1", 30);

    // r1 propuso: ya cuenta como aprobación.
    assert_eq!(e.contrato.try_aprobar(&b, &p, &e.r1), Err(Ok(Error::YaAprobo)));
    e.contrato.aprobar(&b, &p, &e.r2);
    assert_eq!(e.contrato.try_aprobar(&b, &p, &e.r2), Err(Ok(Error::YaAprobo)));
    assert_eq!(e.contrato.pago(&b, &p).aprobaciones.len(), 2);
    assert_eq!(e.token.balance(&e.destino), 0);
}

#[test]
fn quien_no_es_responsable_no_puede_aprobar_ni_proponer_ni_rechazar() {
    let e = preparar();
    let (b, p) = (id(&e.env, "b1"), id(&e.env, "p1"));
    proponer(&e, "p1", 30);
    let intruso = Address::generate(&e.env);

    assert_eq!(e.contrato.try_aprobar(&b, &p, &intruso), Err(Ok(Error::NoEsResponsable)));
    assert_eq!(e.contrato.try_rechazar(&b, &p, &intruso), Err(Ok(Error::NoEsResponsable)));
    assert_eq!(
        e.contrato.try_proponer(&b, &id(&e.env, "p2"), &intruso, &e.destino, &10, &7),
        Err(Ok(Error::NoEsResponsable))
    );
    // El admin tampoco aprueba si no es responsable de la bolsa.
    assert_eq!(e.contrato.try_aprobar(&b, &p, &e.admin), Err(Ok(Error::NoEsResponsable)));
}

#[test]
fn monto_mayor_al_saldo_falla() {
    let e = preparar();
    assert_eq!(
        e.contrato.try_proponer(&id(&e.env, "b1"), &id(&e.env, "p1"), &e.r1, &e.destino, &101, &7),
        Err(Ok(Error::SaldoInsuficiente))
    );
    assert_eq!(
        e.contrato.try_proponer(&id(&e.env, "b1"), &id(&e.env, "p1"), &e.r1, &e.destino, &0, &7),
        Err(Ok(Error::MontoInvalido))
    );
}

#[test]
fn dos_pagos_pendientes_no_pueden_sumar_mas_que_el_saldo() {
    let e = preparar();
    let b = id(&e.env, "b1");
    proponer(&e, "p1", 60);

    // Quedan 40 disponibles: 50 no cabe, aunque el saldo total sea 100.
    assert_eq!(
        e.contrato.try_proponer(&b, &id(&e.env, "p2"), &e.r1, &e.destino, &50, &7),
        Err(Ok(Error::SaldoInsuficiente))
    );
    proponer(&e, "p2", 40);
    assert_eq!(e.contrato.reservado(&b), 100);
    assert_eq!(
        e.contrato.try_proponer(&b, &id(&e.env, "p3"), &e.r1, &e.destino, &1, &7),
        Err(Ok(Error::SaldoInsuficiente))
    );

    // Al rechazar el primero se libera su reserva.
    e.contrato.rechazar(&b, &id(&e.env, "p1"), &e.r2);
    proponer(&e, "p3", 50);
}

#[test]
fn deposito_cero_o_negativo_falla() {
    let e = preparar();
    let b = id(&e.env, "b1");
    assert_eq!(e.contrato.try_depositar(&b, &e.aportante, &0), Err(Ok(Error::MontoInvalido)));
    assert_eq!(e.contrato.try_depositar(&b, &e.aportante, &-5), Err(Ok(Error::MontoInvalido)));
    assert_eq!(e.contrato.saldo(&b), 100);
}

#[test]
fn un_pago_no_se_paga_dos_veces() {
    let e = preparar();
    let (b, p) = (id(&e.env, "b1"), id(&e.env, "p1"));
    proponer(&e, "p1", 30);
    e.contrato.aprobar(&b, &p, &e.r2);
    e.contrato.aprobar(&b, &p, &e.r3);
    assert_eq!(e.token.balance(&e.destino), 30);

    for quien in [&e.r1, &e.r2, &e.r3] {
        assert_eq!(e.contrato.try_aprobar(&b, &p, quien), Err(Ok(Error::PagoNoPendiente)));
    }
    assert_eq!(e.contrato.try_rechazar(&b, &p, &e.r1), Err(Ok(Error::PagoNoPendiente)));
    assert_eq!(e.contrato.try_marcar_vencido(&b, &p), Err(Ok(Error::PagoNoPendiente)));
    // Tampoco se puede reutilizar el mismo identificador de pago.
    assert_eq!(
        e.contrato.try_proponer(&b, &p, &e.r1, &e.destino, &10, &7),
        Err(Ok(Error::PagoExiste))
    );
    assert_eq!(e.token.balance(&e.destino), 30);
    assert_eq!(e.contrato.saldo(&b), 70);
}

#[test]
fn bolsa_duplicada_falla() {
    let e = preparar();
    assert_eq!(
        e.contrato.try_crear_bolsa(&id(&e.env, "b1"), &vec![&e.env, e.r1.clone(), e.r2.clone(), e.r3.clone()]),
        Err(Ok(Error::BolsaExiste))
    );
}

#[test]
fn crear_bolsa_exige_tres_responsables_distintos() {
    let e = preparar();
    let b2 = id(&e.env, "b2");
    assert_eq!(
        e.contrato.try_crear_bolsa(&b2, &vec![&e.env, e.r1.clone(), e.r2.clone()]),
        Err(Ok(Error::ResponsablesInvalidos))
    );
    assert_eq!(
        e.contrato.try_crear_bolsa(&b2, &vec![&e.env, e.r1.clone(), e.r1.clone(), e.r2.clone()]),
        Err(Ok(Error::ResponsablesInvalidos))
    );
    assert_eq!(e.contrato.try_saldo(&b2), Err(Ok(Error::BolsaNoExiste)));
}

#[test]
fn init_solo_una_vez() {
    let e = preparar();
    let otro = Address::generate(&e.env);
    assert_eq!(e.contrato.try_init(&otro, &e.token.address), Err(Ok(Error::YaInicializado)));
}

#[test]
fn cada_operacion_exige_la_firma_correcta() {
    let e = preparar();
    let (b, p) = (id(&e.env, "b1"), id(&e.env, "p1"));

    proponer(&e, "p1", 30);
    assert_eq!(e.env.auths()[0].0, e.r1, "proponer lo firma el proponente");
    e.contrato.aprobar(&b, &p, &e.r2);
    assert_eq!(e.env.auths()[0].0, e.r2, "aprobar lo firma quien aprueba");
    e.contrato.depositar(&b, &e.aportante, &10);
    assert_eq!(e.env.auths()[0].0, e.aportante, "depositar lo firma quien aporta");
    e.contrato.crear_bolsa(&id(&e.env, "b2"), &vec![&e.env, e.r1.clone(), e.r2.clone(), e.r3.clone()]);
    assert_eq!(e.env.auths()[0].0, e.admin, "crear_bolsa lo firma el admin");
}

#[test]
fn las_bolsas_no_comparten_saldo() {
    let e = preparar();
    let b2 = id(&e.env, "b2");
    e.contrato.crear_bolsa(&b2, &vec![&e.env, e.r1.clone(), e.r2.clone(), e.r3.clone()]);
    e.contrato.depositar(&b2, &e.aportante, &20);

    assert_eq!(e.contrato.saldo(&id(&e.env, "b1")), 100);
    assert_eq!(e.contrato.saldo(&b2), 20);
    // 30 cabe en b1 pero no en b2.
    assert_eq!(
        e.contrato.try_proponer(&b2, &id(&e.env, "p1"), &e.r1, &e.destino, &30, &7),
        Err(Ok(Error::SaldoInsuficiente))
    );
}
