local config = require 'config.client'
local settings = require 'config.settings'
local opened, ready, serial = false, false, 0
local published, handlers, options, version = nil, {}, {}, 0
local deadState

local function isDead()
    if deadState ~= nil then return deadState end
    local metadata = QBX.PlayerData.metadata
    return metadata and (metadata.isdead or metadata.inlaststand) or false
end

local function hasEmergencyButton()
    local job = QBX.PlayerData.job
    return job and job.onduty and (job.type == 'leo' or job.type == 'ems')
end

local function canUseRadial()
    local data = QBX.PlayerData
    if not data.citizenid or not data.metadata or data.metadata.ishandcuffed or IsPauseMenuActive() then return false end
    if isDead() then return hasEmergencyButton() end
    local state = LocalPlayer.state
    return state.isLoggedIn and not state.invBusy and not state.invOpen and not lib.progressActive()
end

local function signature()
    local data = QBX.PlayerData
    local job, gang = data.job or {}, data.gang or {}
    return ('%s|%s|%s|%s|%s|%s|%s'):format(data.citizenid, cache.vehicle or 0, job.name, job.onduty, gang.name, isDead(), version)
end

local function translate(label)
    local key = 'menu.' .. label
    local text = locale(key)
    return text == key and label or text
end

local function handler(tbl)
    if tbl.onSelect then return tbl.onSelect end
    if tbl.event then return function() TriggerEvent(tbl.event, tbl.args) end end
    if tbl.serverEvent then return function() TriggerServerEvent(tbl.serverEvent, tbl.args) end end
    if tbl.action then return tbl.action(tbl.arg) end
    if tbl.command then
        return function() ExecuteCommand(tbl.args and ('%s %s'):format(tbl.command, tbl.args) or tbl.command) end
    end
end

local function convert(tbl)
    local id = #handlers + 1
    handlers[id] = { run = false, keepOpen = tbl.keepOpen }
    local node = { id = tostring(id), label = translate(tbl.label or tostring(tbl.id)), icon = tbl.icon or 'circle', keep = tbl.keepOpen or nil }
    if tbl.items then
        node.items = {}
        for i = 1, #tbl.items do node.items[i] = convert(tbl.items[i]) end
    else
        handlers[id].run = handler(tbl) or false
    end
    return node
end

local function vehicleSeats()
    local names = {
        locale('options.driver_seat'),
        locale('options.passenger_seat'),
        locale('options.rear_left_seat'),
        locale('options.rear_right_seat'),
    }
    local items = {}
    for i = 1, GetVehicleModelNumberOfSeats(GetEntityModel(cache.vehicle)) do
        local label = names[i] or locale('options.other_seats')
        items[i] = {
            id = 'vehicleSeat' .. i,
            label = label,
            icon = 'caret-up',
            onSelect = function() TriggerEvent('radialmenu:client:ChangeSeat', i, label) end
        }
    end
    return { id = config.vehicleSeats.id, label = config.vehicleSeats.label, icon = config.vehicleSeats.icon, items = items }
end

local function buildMenu()
    if isDead() then
        return { {
            id = 'emergencybutton2',
            label = locale('options.emergency_button'),
            icon = 'circle-exclamation',
            onSelect = function()
                if QBX.PlayerData.job.type == 'leo' then
                    TriggerEvent('police:client:SendPoliceEmergencyAlert')
                else
                    TriggerServerEvent('hospital:server:emergencyAlert')
                end
            end
        } }
    end

    local menu = {}
    if cache.vehicle then
        local items = { config.vehicleDoors, config.vehicleWindows }
        if config.enableExtraMenu then items[#items + 1] = config.vehicleExtras end
        if config.vehicleSeats then items[#items + 1] = vehicleSeats() end
        menu[1] = { id = 'vehicle', label = locale('options.vehicle'), icon = 'car', items = items }
    end

    for i = 1, #config.menuItems do menu[#menu + 1] = config.menuItems[i] end

    local gang = QBX.PlayerData.gang
    local gangItems = gang and config.gangItems[gang.name]
    if gangItems and next(gangItems) then
        menu[#menu + 1] = { id = 'gangInteractions', label = locale('general.gang_radial'), icon = 'skull-crossbones', items = gangItems }
    end

    local job = QBX.PlayerData.job
    local jobItems = job and job.onduty and config.jobItems[job.name]
    if jobItems and next(jobItems) then
        menu[#menu + 1] = { id = 'jobInteractions', label = locale('general.job_radial'), icon = 'briefcase', items = jobItems }
    end

    for i = 1, #options do menu[#menu + 1] = options[i].data end
    return menu
end

local function publish(current)
    published, handlers = current, {}
    local menu, items = buildMenu(), {}
    for i = 1, #menu do items[i] = convert(menu[i]) end
    SendNUIMessage({
        type = 'menu', menu = items, key = settings.key, language = settings.language,
        text = { title = locale('ui.title'), more = locale('ui.more'), options = locale('ui.options') }
    })
end

local function close()
    if not opened then return end
    opened = false
    SetNuiFocus(false, false)
    SendNUIMessage({ type = 'close', session = serial })
end

local function open()
    if opened or not ready or IsNuiFocused() or not canUseRadial() then return end
    local current = signature()
    if current ~= published then publish(current) end
    serial, opened = serial + 1, true
    SetNuiFocus(true, true)
    SetCursorLocation(0.5, 0.5)
    SendNUIMessage({ type = 'open', session = serial })
    local ticket = serial
    CreateThread(function()
        while true do
            Wait(250)
            if not opened or ticket ~= serial then return end
            if not IsNuiFocused() or signature() ~= published or not canUseRadial() then return close() end
        end
    end)
end

local function valid(data)
    return opened and type(data) == 'table' and data.session == serial
end

RegisterNUICallback('ready', function(_, cb)
    close()
    published, ready = nil, true
    cb(true)
end)

RegisterNUICallback('close', function(data, cb)
    if valid(data) then close() end
    cb(true)
end)

RegisterNUICallback('choose', function(data, cb)
    if not valid(data) then return cb(false) end
    local entry = handlers[tonumber(data.id)]
    local allowed = entry and entry.run and signature() == published and canUseRadial()
    if not allowed or not entry.keepOpen then close() end
    cb(allowed and true or false)
    if allowed then entry.run() end
end)

RegisterCommand('coast_radial', function()
    if opened then close() else open() end
end, false)
RegisterKeyMapping('coast_radial', locale('general.command_description'), 'keyboard', settings.key)

RegisterNetEvent('radialmenu:client:deadradial', function(dead)
    deadState = dead and true or false
end)

RegisterNetEvent('radialmenu:client:ChangeSeat', function(id, label)
    if not cache.vehicle then return end
    if GetResourceState('qbx_seatbelt') == 'started' and exports.qbx_seatbelt:HasHarness() then
        return exports.qbx_core:Notify(locale('error.race_harness_on'), 'error')
    end

    if not IsVehicleSeatFree(cache.vehicle, id - 2) then
        return exports.qbx_core:Notify(locale('error.seat_occupied'), 'error')
    end

    if GetEntitySpeed(cache.vehicle) * 3.6 > 100.0 then
        return exports.qbx_core:Notify(locale('error.vehicle_driving_fast'), 'error')
    end

    SetPedIntoVehicle(cache.ped, cache.vehicle, id - 2)
    exports.qbx_core:Notify(locale('info.switched_seats', label))
end)

RegisterNetEvent('qb-radialmenu:trunk:client:Door', function(plate, door, isOpen)
    if not cache.vehicle or qbx.getVehiclePlate(cache.vehicle) ~= plate then return end
    if isOpen then
        SetVehicleDoorOpen(cache.vehicle, door, false, false)
    else
        SetVehicleDoorShut(cache.vehicle, door, false)
    end
end)

RegisterNetEvent('qb-radialmenu:client:noPlayers', function()
    exports.qbx_core:Notify(locale('error.no_people_nearby'), 'error', 2500)
end)

RegisterNetEvent('qb-radialmenu:client:openDoor', function(door)
    if not cache.vehicle then
        return exports.qbx_core:Notify(locale('error.no_vehicle_found'), 'error', 2500)
    end
    if GetVehicleDoorAngleRatio(cache.vehicle, door) > 0.0 then
        SetVehicleDoorShut(cache.vehicle, door, false)
    else
        SetVehicleDoorOpen(cache.vehicle, door, false, false)
    end
end)

RegisterNetEvent('qbx_radialmenu:client:toggleWindows', function(window)
    if not cache.vehicle then
        return exports.qbx_core:Notify(locale('error.no_vehicle_found'), 'error', 2500)
    end
    if IsVehicleWindowIntact(cache.vehicle, window) then
        RollDownWindow(cache.vehicle, window)
    else
        RollUpWindow(cache.vehicle, window)
    end
end)

RegisterNetEvent('radialmenu:client:setExtra', function(extra)
    if not cache.vehicle then return end
    if cache.seat ~= -1 then
        return exports.qbx_core:Notify(locale('error.not_driver'), 'error', 2500)
    end
    if not DoesExtraExist(cache.vehicle, extra) then
        return exports.qbx_core:Notify(locale('error.extra_not_present', extra), 'error', 2500)
    end
    SetVehicleAutoRepairDisabled(cache.vehicle, true)
    if IsVehicleExtraTurnedOn(cache.vehicle, extra) then
        qbx.setVehicleExtra(cache.vehicle, extra, false)
        exports.qbx_core:Notify(locale('error.extra_deactivated', extra), 'error', 2500)
    else
        qbx.setVehicleExtra(cache.vehicle, extra, true)
        exports.qbx_core:Notify(locale('success.extra_activated', extra), 'success', 2500)
    end
end)

RegisterNetEvent('radialmenu:flipVehicle', function()
    if GetResourceState('qbx_smallresources') ~= 'started' then return end
    exports.qbx_smallresources:FlipVehicle()
end)

local function removeOption(id)
    for i = #options, 1, -1 do
        if options[i].data.id == id then
            table.remove(options, i)
            version = version + 1
        end
    end
end

local function addOption(data, id)
    data.id = data.id or id
    if data.id then removeOption(data.id) end
    options[#options + 1] = { data = data, owner = GetInvokingResource() }
    version = version + 1
    return data.id
end

exports('AddOption', addOption)
exports('RemoveOption', removeOption)
for _, resource in ipairs({ 'qb-radialmenu', 'qbx_radialmenu' }) do
    AddEventHandler(('__cfx_export_%s_AddOption'):format(resource), function(setCB) setCB(addOption) end)
    AddEventHandler(('__cfx_export_%s_RemoveOption'):format(resource), function(setCB) setCB(removeOption) end)
end

RegisterNetEvent('QBCore:Client:OnPlayerUnload', function()
    close()
    deadState = nil
end)

AddEventHandler('onClientResourceStop', function(resource)
    if resource == cache.resource then return close() end
    for i = #options, 1, -1 do
        if options[i].owner == resource then
            table.remove(options, i)
            version = version + 1
        end
    end
end)
