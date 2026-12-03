//! Fondo de las bolsas de Nuestra Bolsa (Stellar testnet).
//!
//! Un solo contrato guarda el fondo de todas las bolsas en el token «SOLES de prueba»
//! (1 token = 1 sol) y solo suelta plata cuando los 3 responsables de la bolsa aprueban.
//! Los identificadores de bolsa y de pago son cuid de la base de datos: no contienen
//! DNI ni nombres.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    String, Vec,
};

/// Un día en ledgers (~5 s por ledger) y TTL de almacenamiento.
const DIA_EN_LEDGERS: u32 = 17_280;
const UMBRAL_TTL: u32 = 7 * DIA_EN_LEDGERS;
const EXTENDER_TTL: u32 = 30 * DIA_EN_LEDGERS;
const SEGUNDOS_POR_DIA: u64 = 86_400;
const APROBACIONES_NECESARIAS: u32 = 3;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    YaInicializado = 1,
    NoInicializado = 2,
    BolsaExiste = 3,
    BolsaNoExiste = 4,
    ResponsablesInvalidos = 5,
    MontoInvalido = 6,
    NoEsResponsable = 7,
    SaldoInsuficiente = 8,
    PagoExiste = 9,
    PagoNoExiste = 10,
    PagoNoPendiente = 11,
    PagoVencido = 12,
    YaAprobo = 13,
    AunNoVence = 14,
    PlazoInvalido = 15,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Estado {
    Pendiente,
    Pagado,
    Rechazado,
    Vencido,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pago {
    pub destino: Address,
    pub monto: i128,
    pub aprobaciones: Vec<Address>,
    pub estado: Estado,
    pub vence: u64,
}

#[contracttype]
enum Clave {
    Admin,
    Token,
    Responsables(String),
    Saldo(String),
    Reservado(String),
    Pago(String, String),
}

// Eventos: quedan en la cadena para que cualquiera pueda seguir cada movimiento.

#[contractevent]
pub struct BolsaCreada {
    #[topic]
    pub bolsa_id: String,
}

#[contractevent]
pub struct Deposito {
    #[topic]
    pub bolsa_id: String,
    pub desde: Address,
    pub monto: i128,
}

#[contractevent]
pub struct PagoPropuesto {
    #[topic]
    pub bolsa_id: String,
    pub pago_id: String,
    pub proponente: Address,
    pub destino: Address,
    pub monto: i128,
    pub vence: u64,
}

#[contractevent]
pub struct PagoAprobado {
    #[topic]
    pub bolsa_id: String,
    pub pago_id: String,
    pub responsable: Address,
    pub aprobaciones: u32,
}

#[contractevent]
pub struct PagoPagado {
    #[topic]
    pub bolsa_id: String,
    pub pago_id: String,
    pub destino: Address,
    pub monto: i128,
}

#[contractevent]
pub struct PagoRechazado {
    #[topic]
    pub bolsa_id: String,
    pub pago_id: String,
    pub responsable: Address,
}

#[contractevent]
pub struct PagoVencidoEvento {
    #[topic]
    pub bolsa_id: String,
    pub pago_id: String,
}

// Acceso al almacenamiento: todo es persistente y extiende su TTL al escribir.

fn leer_instancia<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(
    env: &Env,
    clave: &Clave,
) -> Result<T, Error> {
    env.storage().instance().get(clave).ok_or(Error::NoInicializado)
}

fn token_cliente(env: &Env) -> Result<token::Client<'_>, Error> {
    let direccion: Address = leer_instancia(env, &Clave::Token)?;
    Ok(token::Client::new(env, &direccion))
}

fn responsables_de(env: &Env, bolsa_id: &String) -> Result<Vec<Address>, Error> {
    env.storage()
        .persistent()
        .get(&Clave::Responsables(bolsa_id.clone()))
        .ok_or(Error::BolsaNoExiste)
}

fn guardar<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, clave: &Clave, valor: &V) {
    env.storage().persistent().set(clave, valor);
    env.storage().persistent().extend_ttl(clave, UMBRAL_TTL, EXTENDER_TTL);
}

fn extender_instancia(env: &Env) {
    env.storage().instance().extend_ttl(UMBRAL_TTL, EXTENDER_TTL);
}

fn leer_i128(env: &Env, clave: &Clave) -> i128 {
    env.storage().persistent().get(clave).unwrap_or(0)
}

fn pago_de(env: &Env, bolsa_id: &String, pago_id: &String) -> Result<Pago, Error> {
    env.storage()
        .persistent()
        .get(&Clave::Pago(bolsa_id.clone(), pago_id.clone()))
        .ok_or(Error::PagoNoExiste)
}

fn guardar_pago(env: &Env, bolsa_id: &String, pago_id: &String, pago: &Pago) {
    guardar(env, &Clave::Pago(bolsa_id.clone(), pago_id.clone()), pago);
}

fn exigir_responsable(env: &Env, bolsa_id: &String, quien: &Address) -> Result<(), Error> {
    if responsables_de(env, bolsa_id)?.contains(quien) {
        Ok(())
    } else {
        Err(Error::NoEsResponsable)
    }
}

/// Libera el monto reservado por un pago que ya no se va a pagar.
fn liberar_reserva(env: &Env, bolsa_id: &String, monto: i128) {
    let clave = Clave::Reservado(bolsa_id.clone());
    guardar(env, &clave, &(leer_i128(env, &clave) - monto));
}

#[contract]
pub struct BolsaFondo;

#[contractimpl]
impl BolsaFondo {
    /// Se llama una sola vez: fija la cuenta de tesorería de la app y el token SOLES.
    pub fn init(env: Env, admin: Address, token: Address) -> Result<(), Error> {
        if env.storage().instance().has(&Clave::Admin) {
            return Err(Error::YaInicializado);
        }
        admin.require_auth();
        env.storage().instance().set(&Clave::Admin, &admin);
        env.storage().instance().set(&Clave::Token, &token);
        extender_instancia(&env);
        Ok(())
    }

    /// Registra una bolsa con exactamente 3 responsables distintos. Solo el admin.
    pub fn crear_bolsa(env: Env, bolsa_id: String, responsables: Vec<Address>) -> Result<(), Error> {
        let admin: Address = leer_instancia(&env, &Clave::Admin)?;
        admin.require_auth();

        if responsables.len() != APROBACIONES_NECESARIAS {
            return Err(Error::ResponsablesInvalidos);
        }
        for i in 0..responsables.len() {
            for j in (i + 1)..responsables.len() {
                if responsables.get_unchecked(i) == responsables.get_unchecked(j) {
                    return Err(Error::ResponsablesInvalidos);
                }
            }
        }
        if env.storage().persistent().has(&Clave::Responsables(bolsa_id.clone())) {
            return Err(Error::BolsaExiste);
        }

        guardar(&env, &Clave::Responsables(bolsa_id.clone()), &responsables);
        guardar(&env, &Clave::Saldo(bolsa_id.clone()), &0i128);
        guardar(&env, &Clave::Reservado(bolsa_id.clone()), &0i128);
        extender_instancia(&env);
        BolsaCreada { bolsa_id }.publish(&env);
        Ok(())
    }

    /// Mueve SOLES de `desde` al contrato y los suma al saldo de la bolsa.
    pub fn depositar(env: Env, bolsa_id: String, desde: Address, monto: i128) -> Result<(), Error> {
        desde.require_auth();
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        responsables_de(&env, &bolsa_id)?; // la bolsa debe existir
        let token = token_cliente(&env)?;

        token.transfer(&desde, &env.current_contract_address(), &monto);

        let clave = Clave::Saldo(bolsa_id.clone());
        guardar(&env, &clave, &(leer_i128(&env, &clave) + monto));
        extender_instancia(&env);
        Deposito { bolsa_id, desde, monto }.publish(&env);
        Ok(())
    }

    /// Un responsable propone un pago. Cuenta como la primera aprobación y reserva el monto,
    /// para que varios pagos pendientes nunca sumen más que el saldo.
    pub fn proponer(
        env: Env,
        bolsa_id: String,
        pago_id: String,
        proponente: Address,
        destino: Address,
        monto: i128,
        dias: u32,
    ) -> Result<(), Error> {
        proponente.require_auth();
        exigir_responsable(&env, &bolsa_id, &proponente)?;
        if monto <= 0 {
            return Err(Error::MontoInvalido);
        }
        if dias == 0 {
            return Err(Error::PlazoInvalido);
        }
        if env.storage().persistent().has(&Clave::Pago(bolsa_id.clone(), pago_id.clone())) {
            return Err(Error::PagoExiste);
        }

        let saldo = leer_i128(&env, &Clave::Saldo(bolsa_id.clone()));
        let reservado_clave = Clave::Reservado(bolsa_id.clone());
        let reservado = leer_i128(&env, &reservado_clave);
        if monto > saldo - reservado {
            return Err(Error::SaldoInsuficiente);
        }

        let vence = env.ledger().timestamp() + (dias as u64) * SEGUNDOS_POR_DIA;
        let mut aprobaciones = Vec::new(&env);
        aprobaciones.push_back(proponente.clone());
        let pago = Pago { destino: destino.clone(), monto, aprobaciones, estado: Estado::Pendiente, vence };

        guardar(&env, &reservado_clave, &(reservado + monto));
        guardar_pago(&env, &bolsa_id, &pago_id, &pago);
        extender_instancia(&env);
        PagoPropuesto { bolsa_id, pago_id, proponente, destino, monto, vence }.publish(&env);
        Ok(())
    }

    /// Un responsable aprueba. Con la tercera aprobación el contrato paga al destino.
    pub fn aprobar(env: Env, bolsa_id: String, pago_id: String, responsable: Address) -> Result<(), Error> {
        responsable.require_auth();
        exigir_responsable(&env, &bolsa_id, &responsable)?;

        let mut pago = pago_de(&env, &bolsa_id, &pago_id)?;
        if pago.estado != Estado::Pendiente {
            return Err(Error::PagoNoPendiente);
        }
        if env.ledger().timestamp() >= pago.vence {
            return Err(Error::PagoVencido);
        }
        if pago.aprobaciones.contains(&responsable) {
            return Err(Error::YaAprobo);
        }

        pago.aprobaciones.push_back(responsable.clone());
        let total = pago.aprobaciones.len();
        PagoAprobado { bolsa_id: bolsa_id.clone(), pago_id: pago_id.clone(), responsable, aprobaciones: total }
            .publish(&env);

        if total >= APROBACIONES_NECESARIAS {
            // Se actualiza el estado antes de mover el dinero.
            pago.estado = Estado::Pagado;
            guardar_pago(&env, &bolsa_id, &pago_id, &pago);

            let saldo_clave = Clave::Saldo(bolsa_id.clone());
            guardar(&env, &saldo_clave, &(leer_i128(&env, &saldo_clave) - pago.monto));
            liberar_reserva(&env, &bolsa_id, pago.monto);
            token_cliente(&env)?.transfer(&env.current_contract_address(), &pago.destino, &pago.monto);
            PagoPagado { bolsa_id, pago_id, destino: pago.destino.clone(), monto: pago.monto }.publish(&env);
        } else {
            guardar_pago(&env, &bolsa_id, &pago_id, &pago);
        }
        extender_instancia(&env);
        Ok(())
    }

    /// Un responsable rechaza el pago: se libera lo reservado.
    pub fn rechazar(env: Env, bolsa_id: String, pago_id: String, responsable: Address) -> Result<(), Error> {
        responsable.require_auth();
        exigir_responsable(&env, &bolsa_id, &responsable)?;

        let mut pago = pago_de(&env, &bolsa_id, &pago_id)?;
        if pago.estado != Estado::Pendiente {
            return Err(Error::PagoNoPendiente);
        }
        pago.estado = Estado::Rechazado;
        guardar_pago(&env, &bolsa_id, &pago_id, &pago);
        liberar_reserva(&env, &bolsa_id, pago.monto);
        extender_instancia(&env);
        PagoRechazado { bolsa_id, pago_id, responsable }.publish(&env);
        Ok(())
    }

    /// Cualquiera puede marcar como vencido un pago pendiente cuyo plazo ya pasó.
    pub fn marcar_vencido(env: Env, bolsa_id: String, pago_id: String) -> Result<(), Error> {
        let mut pago = pago_de(&env, &bolsa_id, &pago_id)?;
        if pago.estado != Estado::Pendiente {
            return Err(Error::PagoNoPendiente);
        }
        if env.ledger().timestamp() < pago.vence {
            return Err(Error::AunNoVence);
        }
        pago.estado = Estado::Vencido;
        guardar_pago(&env, &bolsa_id, &pago_id, &pago);
        liberar_reserva(&env, &bolsa_id, pago.monto);
        extender_instancia(&env);
        PagoVencidoEvento { bolsa_id, pago_id }.publish(&env);
        Ok(())
    }

    // Lecturas (sin firma ni costo al simularlas).

    /// SOLES que la bolsa tiene en el contrato (incluye lo reservado por pagos pendientes).
    pub fn saldo(env: Env, bolsa_id: String) -> Result<i128, Error> {
        responsables_de(&env, &bolsa_id)?;
        Ok(leer_i128(&env, &Clave::Saldo(bolsa_id)))
    }

    /// SOLES reservados por pagos pendientes.
    pub fn reservado(env: Env, bolsa_id: String) -> Result<i128, Error> {
        responsables_de(&env, &bolsa_id)?;
        Ok(leer_i128(&env, &Clave::Reservado(bolsa_id)))
    }

    pub fn pago(env: Env, bolsa_id: String, pago_id: String) -> Result<Pago, Error> {
        pago_de(&env, &bolsa_id, &pago_id)
    }

    pub fn responsables(env: Env, bolsa_id: String) -> Result<Vec<Address>, Error> {
        responsables_de(&env, &bolsa_id)
    }
}

#[cfg(test)]
mod test;
