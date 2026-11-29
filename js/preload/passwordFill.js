/**
Simple username/password field detector and auto-filler.

When page is loaded, we try to find any input fields with specific name
attributes. If we find something useful, we dispatch an IPC event
'password-autofill' to signal that we want to check if there is auto-fill data
available.

When we receive back an IPC event 'password-autofill-match' with auto-fill
data, we do one of two things:

- If there's a single credentials match, we fill the input fields with that
  data.

- If there's more than one match, we add a focus event listener on the
  username/email fields that will display a small overlay div with available
  options. When user selects one of the options, we fill the input fields with
  credentials data from the selection.

This code doesn't work with JS-based forms. We don't listen to all DOM changes,
we expect the login form to be present in the HTML code at page load. We can
add a MutationObserver to the document, or DOMNodeInserted listener, but I
wanted to keep it lightweight and not impact browser performace too much.
*/

// "carbon:password"

const getKeyIcon = () => {
  const keyIcon = '<svg width="22px" height="22px" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true" focusable="false" width="1em" height="1em" style="vertical-align: -0.125em;-ms-transform: rotate(360deg); -webkit-transform: rotate(360deg); transform: rotate(360deg);" preserveAspectRatio="xMidYMid meet" viewBox="0 0 32 32"><path d="M21 2a9 9 0 0 0-9 9a8.87 8.87 0 0 0 .39 2.61L2 24v6h6l10.39-10.39A9 9 0 0 0 30 11.74a8.77 8.77 0 0 0-1.65-6A9 9 0 0 0 21 2zm0 16a7 7 0 0 1-2-.3l-1.15-.35l-.85.85l-3.18 3.18L12.41 20L11 21.41l1.38 1.38l-1.59 1.59L9.41 23L8 24.41l1.38 1.38L7.17 28H4v-3.17L13.8 15l.85-.85l-.29-.95a7.14 7.14 0 0 1 3.4-8.44a7 7 0 0 1 10.24 6a6.69 6.69 0 0 1-1.09 4A7 7 0 0 1 21 18z" fill="currentColor"/><circle cx="22" cy="10" r="2" fill="currentColor"/></svg>'

  const keyIconPolicy = trustedTypes.createPolicy('minAutofillTrustedKeyIcon', {
    createHTML: (string) => string
  })

  return keyIconPolicy.createHTML(keyIcon)
}

const keyIcon = getKeyIcon()

// Ref to added unlock button.
var currentAutocompleteList = null

// Tries to find if an element has a specific attribute value that contains at
// least one of the values from 'matches' array.
function checkAttributes (element, attributes, matches) {
  for (const attribute of attributes) {
    const value = element.getAttribute(attribute)
    if (value == null) { continue }
    if (matches.some(match => value.toLowerCase().includes(match))) {
      return true
    }
  }
  return false
}

// Gets all input fields on a page that contain at least one of the provided
// strings in their name attribute.
function getBestInput (names, exclusionNames, types) {
  const allFields = [
    ...(document.querySelectorAll('form input') || []),
    ...(document.querySelectorAll('input') || [])
  ]
  // this list includes duplicates, but we only use the first one we find that matches, so there's no need to dedupe

  for (const field of allFields) {
    // checkAttribute won't work here because type can be a property but not an attribute
    if (!types.includes(field.type)) {
      continue
    }

    // We expect the field to have either 'name', 'formcontrolname' or 'id' attribute
    // that we can use to identify it as a login form input field.
    if (names.length === 0 || checkAttributes(field, ['name', 'formcontrolname', 'id', 'placholder', 'aria-label'], names)) {
      if (!checkAttributes(field, ['name', 'formcontrolname', 'id', 'placeholder', 'aria-label'], exclusionNames) && field.type !== 'hidden') {
        return field
      }
    }
  }
  return null
}

// Shortcut to get username fields from a page.
function getBestUsernameField () {
  return getBestInput(['user', 'name', 'mail', 'login', 'auth', 'identifier', 'account', 'acct'], ['confirm', 'filename'], ['text', 'email'])
}

// Shortcut to get password fields from a page.
function getBestPasswordField () {
  return getBestInput([], [], ['password'])
}

// Get a "confirm password" field, that is different from the given password input
function getPasswordConfirmationField (primaryField) {
  const autocompleteMarkedFields = Array.from(document.querySelectorAll('[autocomplete="new-password"]'))
  // If there is at lest one marked field in the docuemnt, assume the confirm password field is marked too
  if (autocompleteMarkedFields.length > 0) {
    return autocompleteMarkedFields.find(field => field !== primaryField)
  } else {
    const bestConfirmInput = getBestInput(['confirm', 'retype'], [], ['password'])
    if (bestConfirmInput && bestConfirmInput !== primaryField) {
      return bestConfirmInput
    }
  }
  return null
}

// Removes credentials list overlay.
function removeAutocompleteList () {
  if (currentAutocompleteList && currentAutocompleteList.parentNode) {
    currentAutocompleteList.parentNode.removeChild(currentAutocompleteList)
  }
}

// Populates username/password fields with provided credentials.
function fillCredentials (credentials) {
  const { username, password } = credentials
  const inputEvents = ['keydown', 'keypress', 'keyup', 'input', 'change']

  const usernameField = getBestUsernameField()
  if (usernameField) {
    usernameField.value = username
    for (const event of inputEvents) {
      usernameField.dispatchEvent(new Event(event, { bubbles: true }))
    }
  }

  const passwordField = getBestPasswordField()
  if (passwordField) {
    passwordField.value = password
    for (const event of inputEvents) {
      passwordField.dispatchEvent(new Event(event, { bubbles: true }))
    }
  }
}

function requestAutofill (fromButton) {
  if (getBestPasswordField()) {
    ipc.send('password-autofill', fromButton ? { plusFromButton: true } : undefined)
  }
}

/* Min+: Brave/Chrome-style filling. Focus a login field and a list of the logins saved for this site appears
   under it; pick one to fill it in. No key button, and nothing gets filled without you choosing. */
var plusCreds = null // null = not asked yet for this page
var plusAsked = false
var plusPickerFor = null
var plusShortcut = false

function plusIsLoginField (target) {
  if (!(target instanceof HTMLInputElement)) return false
  const pw = getBestPasswordField()
  if (!pw) return false
  const user = getBestUsernameField()
  return target.isSameNode(pw) || !!(user && target.isSameNode(user))
}

function plusClosePicker () {
  if (currentAutocompleteList && currentAutocompleteList.parentNode) currentAutocompleteList.parentNode.removeChild(currentAutocompleteList)
  currentAutocompleteList = null
  plusPickerFor = null
}

function plusShowPicker (field) {
  if (!plusCreds || plusCreds.length === 0 || !field || !field.isConnected) return
  if (plusPickerFor === field && currentAutocompleteList) return
  plusClosePicker()
  const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  const c = dark ? { bg: '#202124', fg: '#e8eaed', sub: '#9aa0a6', hover: '#303134', line: '#3c4043' } : { bg: '#ffffff', fg: '#202124', sub: '#5f6368', hover: '#f1f3f4', line: '#dadce0' }
  const font = 'system-ui, "Segoe UI", sans-serif'
  const r = field.getBoundingClientRect()
  const box = document.createElement('div')
  box.id = 'password-autocomplete-list'
  box.style.cssText = 'all: initial; position: absolute; z-index: 2147483647; box-sizing: border-box; padding: 6px 0;' +
    'border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.25); opacity: 0; transform: translateY(-4px);' +
    'transition: opacity .12s, transform .12s; background:' + c.bg + '; border: 1px solid ' + c.line + ';'
  box.style.left = (window.scrollX + r.left) + 'px'
  box.style.top = (window.scrollY + r.bottom + 4) + 'px'
  box.style.width = Math.max(240, r.width) + 'px'

  const head = document.createElement('div')
  head.textContent = 'Saved logins for ' + window.location.hostname.replace(/^www\./, '')
  head.style.cssText = 'all: initial; display: block; padding: 4px 12px 6px; font: 11px ' + font + '; color:' + c.sub + ';'
  box.appendChild(head)

  plusCreds.forEach(function (cred) {
    const row = document.createElement('div')
    row.style.cssText = 'all: initial; display: flex; align-items: center; gap: 10px; padding: 7px 12px; cursor: pointer;'
    const icon = document.createElement('div')
    icon.style.cssText = 'all: initial; display: block; width: 16px; height: 16px; flex: none; color:' + c.sub + ';'
    icon.innerHTML = keyIcon
    if (icon.firstChild) { icon.firstChild.setAttribute('width', '16px'); icon.firstChild.setAttribute('height', '16px') }
    const text = document.createElement('div')
    text.style.cssText = 'all: initial; display: block; min-width: 0;'
    const name = document.createElement('div')
    name.textContent = cred.username || '(no username)'
    name.style.cssText = 'all: initial; display: block; font: 600 13px ' + font + '; color:' + c.fg + '; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;'
    const dots = document.createElement('div')
    dots.textContent = '••••••••'
    dots.style.cssText = 'all: initial; display: block; font: 11px ' + font + '; color:' + c.sub + ';'
    text.appendChild(name)
    text.appendChild(dots)
    row.appendChild(icon)
    row.appendChild(text)
    row.addEventListener('mouseenter', function (e) { if (e.isTrusted) row.style.background = c.hover })
    row.addEventListener('mouseleave', function (e) { if (e.isTrusted) row.style.background = 'transparent' })
    // mousedown (not click) so the field keeps focus and the list doesn't close first
    row.addEventListener('mousedown', function (e) {
      if (!e.isTrusted) return
      e.preventDefault()
      fillCredentials(cred)
      plusClosePicker()
      const pw = getBestPasswordField()
      if (pw) pw.focus()
    })
    box.appendChild(row)
  })

  document.body.appendChild(box)
  currentAutocompleteList = box
  plusPickerFor = field
  requestAnimationFrame(function () { box.style.opacity = '1'; box.style.transform = 'none' })
}

function maybeAddUnlockButton (target) {
  if (!plusIsLoginField(target)) return
  if (plusCreds) {
    // like Chrome/Brave: only offer logins for an empty field (not right after one was filled in)
    if (!target.value) plusShowPicker(target)
  } else if (!plusAsked) {
    plusAsked = true
    requestAutofill()
  }
}

function checkInitialFocus () {
  maybeAddUnlockButton(document.activeElement)
}

function handleFocus (event) {
  if (!event.isTrusted) return
  maybeAddUnlockButton(event.target)
}

function handleBlur (event) {
  if (!event.isTrusted) return
  if (event.target === plusPickerFor) {
    setTimeout(function () { if (document.activeElement !== plusPickerFor) plusClosePicker() }, 150)
  }
}

window.addEventListener('keydown', function (e) {
  if (e.isTrusted && e.key === 'Escape' && currentAutocompleteList) plusClosePicker()
}, true)
// typing your own username means you're not picking a saved one
window.addEventListener('input', function (e) {
  if (e.isTrusted && e.target === plusPickerFor) plusClosePicker()
}, true)

// Handle credentials fetched from the backend. Credentials are expected to be
// an array of { username, password, manager } objects.
ipc.on('password-autofill-match', (event, data) => {
  if (data.hostname !== window.location.hostname) {
    throw new Error('password origin must match current page origin')
  }
  plusCreds = data.credentials || []
  const focused = document.activeElement
  if (plusIsLoginField(focused) && !focused.value) {
    plusShowPicker(focused)
  } else if (plusCreds.length > 0 && plusShortcut) {
    plusShortcut = false
    const first = getBestUsernameField() || getBestPasswordField()
    if (first) first.focus()
  }
})

// Trigger autofill check from keyboard shortcut.
ipc.on('password-autofill-shortcut', (event) => {
  plusAsked = true
  plusShortcut = true
  requestAutofill(true)
})

// Autofill enabled event handler. Initializes focus listeners for input fields.
ipc.on('password-autofill-enabled', (event) => {
  checkInitialFocus()

  // Add default focus event listeners.
  window.addEventListener('blur', handleBlur, true)
  window.addEventListener('focus', handleFocus, true)
})

// Check if password autofill is configured.
window.addEventListener('load', function (event) {
  if (!event.isTrusted) return
  ipc.send('password-autofill-check')
})

// send passwords back to the main process so they can be saved to storage
function handleFormSubmit (event) {
  if (event && !event.isTrusted) return
  var usernameValue = getBestUsernameField()?.value
  var passwordValue = getBestPasswordField()?.value

  if ((usernameValue && usernameValue.length > 0) && (passwordValue && passwordValue.length > 0)) {
    ipc.send('password-form-filled', [window.location.toString(), usernameValue, passwordValue])
  }
}

window.addEventListener('submit', handleFormSubmit)

// watch for clicks on button[type=submit]
window.addEventListener('click', function (e) {
  if (!e.isTrusted) return
  const path = (e.path) || (e.composed && e.composedPath())
  if (!path) {
    return
  }
  path.forEach(function (el) {
    if (el.tagName === 'BUTTON' && el.getAttribute('type') === 'submit' && !el.disabled) {
      handleFormSubmit()
    }
  })
}, true)

electron.webFrame.executeJavaScript(`
var origSubmit = HTMLFormElement.prototype.submit;
HTMLFormElement.prototype.submit = function () {
  window.postMessage({message: 'formSubmit'})
  origSubmit.apply(this, arguments)
}
`)

window.addEventListener('message', function (e) {
  if (!e.isTrusted) return
  if (e.data && e.data.message && e.data.message === 'formSubmit') {
    handleFormSubmit()
  }
})

const passwordGenerationCharset = 'bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ0123456789-_!'

function fillWithInputEvent (input, value) {
  input.value = value
  const simulatedEvent = new InputEvent('input', {
    inputType: 'insertReplacementText',
    data: value
  })
  input.dispatchEvent(simulatedEvent)
}

/*
Multiple generation requests use the same password for a 5-minute period so that it's easier to fill "confirm password" fields
Since this script is part of the preload, it will only persist for a single page navigation
*/
let priorGeneratedPassword = ''

ipc.on('generate-password', function (location) {
  var input = (document.activeElement.matches('input[type=password]')) ? document.activeElement : Array.from(document.elementsFromPoint(location.x, location.y)).filter(el => el.matches('input[type=password]'))

  if (input) {
    let generatedPassword = ''

    if (priorGeneratedPassword) {
      generatedPassword = priorGeneratedPassword
    } else {
      // Math.random would probably suffice also, as the page is about to have access to the password anyway once we insert it into the field.
      const values = new Uint8Array(16)
      crypto.getRandomValues(values)

      values.forEach(function (value) {
        generatedPassword += passwordGenerationCharset[Math.floor((value / 256) * passwordGenerationCharset.length)]
      })

      priorGeneratedPassword = generatedPassword
      setTimeout(() => {
        priorGeneratedPassword = ''
      }, 5 * 60 * 1000)
    }

    fillWithInputEvent(input, generatedPassword)

    var confirmationInput = getPasswordConfirmationField(input)

    if (confirmationInput) {
      fillWithInputEvent(confirmationInput, generatedPassword)
    }

    setTimeout(function () {
      if (input.value === generatedPassword) {
        var usernameValue = getBestUsernameField()?.value
        ipc.send('password-form-filled', [window.location.hostname, usernameValue, generatedPassword])
      }
    }, 0)
  }
})
