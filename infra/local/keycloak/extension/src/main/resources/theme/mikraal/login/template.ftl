<#--
  The frame of every page. mikraal's use `page`; `registrationLayout` is the one Keycloak's own templates ask for, so that a page
  without one of ours still looks like the rest.
-->
<#import "ui.ftl" as ui>
<#import "pieces.ftl" as pieces>

<#macro page title hero=false>
<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="robots" content="noindex, nofollow">
<meta name="format-detection" content="telephone=no">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="${hero?then(pieces.colours.morado, pieces.colours.blanco)}">
<title>${title?replace("\n", " ")} · mikraal</title>
<link rel="icon" href="${url.resourcesPath}/img/icon.png">
<link rel="stylesheet" href="${url.resourcesPath}/css/mikraal.css?${pieces.mark}">
<script type="module" src="${url.resourcesPath}/js/page.js?${pieces.mark}"></script>
<#-- The space is on purpose: before a closing tag without it Keycloak writes a script of its own, which our content security
  policy would stop with a complaint. page.js does the same as that script. -->
</head >
<body<#if authenticationSession??> data-attempt="${authenticationSession.authSessionIdHash}"</#if><#if url.ssoLoginInOtherTabsUrl?has_content && !(isAppInitiatedAction??)> data-signed-in="${url.ssoLoginInOtherTabsUrl}"</#if>>
<div class="app-column"><main class="screen-screen<#if hero> screen-withHero</#if>">
<#nested>
</main></div>
</body>
</html>
</#macro>

<#-- What scrolls. -->
<#macro content>
<div class="screen-content"><#nested></div>
</#macro>

<#macro header>
<div class="screen-header"><#nested></div>
</#macro>

<#-- The main action, fixed at the bottom. -->
<#macro actions>
<div class="screen-footer screen-covering"><#nested></div>
</#macro>

<#-- A message that belongs to no field. -->
<#macro message>
<#-- Inside this file `message` is the macro. -->
<#local said = .data_model.message!"">
<#if said?has_content && said.summary?has_content>
<@ui.notice role=(said.type == "error" || said.type == "warning")?then("alert", "status")>${kcSanitize(said.summary)?no_esc}</@ui.notice>
</#if>
</#macro>

<#-- A page that only says something and gives a way on. -->
<#macro statement title text id="">
<@page title=title>
<div class="screen-body"<#if id?has_content> id="${id}"</#if>>
<@content>
<@header><@ui.logo/></@header>
<div class="account-titleBlock"><@ui.headline>${title}</@ui.headline><p class="ui-subtitle">${text}</p></div>
</@content>
<@actions><#nested></@actions>
</div>
</@page>
</#macro>

<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<@page title="mikraal">
<div class="screen-body">
<@content>
<@header><@ui.logo/></@header>
<@ui.headline><#nested "header"></@ui.headline>
<#if displayMessage><@.namespace.message/></#if>
<div class="stock"><#nested "form"><#if displayInfo><#nested "info"></#if></div>
</@content>
</div>
</@page>
</#macro>
