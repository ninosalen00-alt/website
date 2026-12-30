import { eventTypes, packages, services, statuses, today } from '../shared/catalog.js'

export class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function requireValid(condition, message) {
  if (!condition) throw new RequestError(400, message)
}

// Whitelist the input at each endpoint. Reject calculated and account fields
// even if a caller includes the correct value.
export function fields(body, allowed) {
  requireValid(
    body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      Object.keys(body).every((key) => allowed.includes(key)),
    'Unexpected fields in this request.',
  )
}

function text(value, label, maxLength, optional = false) {
  if (optional && value === undefined) return ''
  requireValid(typeof value === 'string', `Enter ${label}.`)
  const result = value.trim()
  requireValid(optional || result, `Enter ${label}.`)
  requireValid(result.length <= maxLength, `${label} must be at most ${maxLength} characters.`)
  requireValid(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(result), `Invalid characters in ${label}.`)
  return result
}

function phoneNumber(value) {
  const result = text(value, 'Phone number', 30)
  const length = result.replace(/\D/g, '').length
  requireValid(
    /^\+?[0-9 ()-]+$/.test(result) && length >= 7 && length <= 15,
    'Enter a phone number with 7 to 15 digits.',
  )
  return result
}

export function accountInput(body, signup) {
  fields(body, signup ? ['fullName', 'username', 'phone', 'password'] : ['username', 'password'])
  const username = text(body.username, 'Username', 32)
  requireValid(
    /^[A-Za-z0-9_.-]{3,32}$/.test(username),
    'Use 3 to 32 letters, numbers, periods, hyphens or underscores for your username.',
  )
  const { password } = body
  requireValid(
    typeof password === 'string' && password.trim() && password.length <= 128,
    'Enter a password of up to 128 characters.',
  )
  if (!signup) return { username, password }
  requireValid(password.length >= 8, 'Use at least 8 characters for your password.')
  return {
    username,
    password,
    fullName: text(body.fullName, 'Full name', 100),
    phone: phoneNumber(body.phone),
  }
}

export function bookingInput(body) {
  fields(body, [
    'service',
    'packageId',
    'option',
    'eventType',
    'eventDate',
    'eventTime',
    'boothStart',
    'venue',
    'phone',
    'notes',
  ])
  const { service, packageId = null, option = null, eventType, eventDate, eventTime } = body
  const boothStart = body.boothStart || null
  requireValid(boothStart === null || (service !== 'Digital Printing' && typeof boothStart === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(boothStart)), 'Choose a valid booth start time.')
  requireValid(services.includes(service), 'Choose a service.')
  if (service === 'Digital Printing') {
    requireValid(packageId === null && option === null, 'Printing alone has no booth package.')
  } else {
    const pkg = packages.find((item) => item.id === packageId)
    requireValid(pkg, 'Choose a booth package.')
    requireValid(
      pkg.magneticPrice != null ? ['Regular', 'Magnetic'].includes(option) : option === null,
      'Choose a valid photo option for this package.',
    )
  }
  requireValid(eventTypes.includes(eventType), 'Choose an event type.')
  requireValid(
    typeof eventDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(eventDate) &&
      Number.isFinite(Date.parse(eventDate)) &&
      new Date(eventDate).toISOString().slice(0, 10) === eventDate,
    'Choose a valid event date.',
  )
  requireValid(eventDate >= today(), 'The event date cannot be in the past.')
  requireValid(
    typeof eventTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(eventTime),
    'Choose a valid event time.',
  )
  return {
    service,
    packageId,
    option,
    eventType,
    eventDate,
    eventTime,
    boothStart,
    venue: text(body.venue, 'Venue or address', 200),
    phone: phoneNumber(body.phone),
    notes: text(body.notes, 'Notes', 1000, true),
  }
}

export function reviewInput(body) {
  fields(body, ['status', 'locationFee', 'adminNote'])
  const { status, locationFee } = body
  requireValid(statuses.includes(status), 'Choose a valid booking status.')
  requireValid(
    Number.isSafeInteger(locationFee) && locationFee >= 0 && locationFee <= 1_000_000,
    'The location fee must be a whole number from 0 to 1,000,000 pesos.',
  )
  return { status, locationFee, adminNote: text(body.adminNote, 'Admin note', 1000, true) }
}
