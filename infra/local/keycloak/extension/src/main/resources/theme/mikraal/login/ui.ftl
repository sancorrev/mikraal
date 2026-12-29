<#--
  The pieces of the family app (web/family/components), for Keycloak's pages. Looks come from its CSS and drawings from its
  icons, both generated; here is only the HTML.
-->
<#import "pieces.ftl" as pieces>

<#macro icon name size=22>
<svg aria-hidden="true" viewBox="0 0 24 24" width="${size?c}" height="${size?c}" class="ui-icon"><#list pieces.icons[name] as d><path d="${d}"/></#list></svg>
</#macro>

<#macro featherShape stroke transform="" class="">
<g class="${class}"<#if transform?has_content> transform="${transform}"</#if>><#list pieces.feather as d><path d="${d}"/></#list><path d="M50 74 V95" class="stem" stroke-width="${stroke}"/></g>
</#macro>

<#macro feather class>
<svg aria-hidden="true" viewBox="34 4 33 94" preserveAspectRatio="none" class="ui-feather ${class}"><@featherShape stroke="4" class="lila"/></svg>
</#macro>

<#macro featherTrio>
<svg aria-hidden="true" viewBox="9 13 82 82" class="ui-feather account-trio">
<@featherShape stroke="4.6" class="side" transform="translate(0 -8) translate(50 95) rotate(-40) scale(0.64) translate(-50 -95)"/>
<@featherShape stroke="4.6" class="side" transform="translate(0 -8) translate(50 95) rotate(40) scale(0.64) translate(-50 -95)"/>
<@featherShape stroke="4" class="middle" transform="translate(0 -8) translate(50 95) rotate(0) scale(0.8) translate(-50 -95)"/>
<circle cx="50" cy="87" r="5" class="middle"/></svg>
</#macro>

<#-- The mark, on the pages that the app has not designed. -->
<#macro logo>
<img src="${url.resourcesPath}/img/logo.svg" alt="mikraal" width="127" height="28" class="logo">
</#macro>

<#macro headline class="">
<h1 class="ui-headline ${class}"><#nested></h1>
</#macro>

<#-- An error is announced as soon as the page opens; the rest, without interrupting. -->
<#macro notice id="" role="alert">
<p<#if id?has_content> id="${id}"</#if> role="${role}" class="ui-errorText"><@icon name="alert" size=20/><span><#nested></span></p>
</#macro>

<#macro stepBar step total=3>
<div role="img" aria-label="${msg("stepOf", step, total)}" class="ui-steps"><#list 1..total as i><span class="ui-step<#if i lte step> ui-stepDone</#if>"></span></#list></div>
</#macro>

<#macro back href onLight=false>
<a href="${href}" aria-label="${msg("back")}" class="ui-square<#if onLight> ui-squareWhite</#if>"><@icon name="chevronLeft"/></a>
</#macro>

<#macro submit kind="primary" name="" value="" arrow=true>
<button type="submit" class="ui-button ui-${kind}<#if arrow> ui-spread</#if>"<#if name?has_content> name="${name}" value="${value}"</#if> data-busy="${msg("busy")}"><span class="ui-label"><#nested></span><#if arrow><@icon name="arrowRight"/></#if></button>
</#macro>

<#macro buttonLink href kind="quiet" arrow=false id="">
<a href="${href}"<#if id?has_content> id="${id}"</#if> class="ui-button ui-${kind}<#if arrow> ui-spread</#if>"><span class="ui-label"><#nested></span><#if arrow><@icon name="arrowRight"/></#if></a>
</#macro>

<#--
  A field with its error under it. `invalid` marks it without a message of its own, when one below covers several.
  After an answer with errors the focus goes to the first, and with it what is wrong. The rest of the attributes go as they are.
-->
<#macro field name label type="text" value="" error="" invalid=false describedBy="" focus=false extra...>
<#local bad = invalid || error?has_content>
<#local described = [error?has_content?then(name + "-error", ""), describedBy]?filter(x -> x?has_content)?join(" ")>
<div>
<div class="ui-field<#if bad> ui-fieldError</#if>">
<span class="ui-fieldBody"><label for="${name}" class="ui-fieldLabel">${label}</label>
<input id="${name}" name="${name}" type="${type}" class="ui-fieldInput"<#if value?has_content> value="${value}"</#if><#if bad> aria-invalid="true"</#if><#if described?has_content> aria-describedby="${described}"</#if><#if focus || bad> autofocus</#if><#list extra as k, v> ${k}="${v}"</#list>></span>
<#if type == "password"><button type="button" hidden aria-label="${msg("showPassword")}" aria-pressed="false" aria-controls="${name}" data-reveal class="ui-square ui-reveal"><@icon name="eye"/></button></#if>
</div>
<#if error?has_content><@notice id=name + "-error">${error}</@notice></#if>
</div>
</#macro>

<#macro emailField name value="" error="" invalid=false describedBy="" autocomplete="username" focus=false>
<@field name=name label=msg("email") type="email" value=value error=error invalid=invalid describedBy=describedBy focus=focus
  autocomplete=autocomplete inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false"/>
</#macro>

<#macro codeField name label error="" describedBy="" focus=true>
<@field name=name label=label error=error describedBy=describedBy focus=focus autocomplete="one-time-code" inputmode="numeric"
  autocapitalize="none" autocorrect="off" spellcheck="false"/>
</#macro>

<#-- So that the password manager knows which account the password is for. -->
<#macro whose email>
<input type="email" name="username" value="${email}" autocomplete="username" readonly tabindex="-1" aria-hidden="true" class="visually-hidden">
</#macro>

<#function errorOf names...>
<#return messagesPerField.existsError(names)?then(messagesPerField.getFirstError(names), "")>
</#function>

<#-- Where the web that brought the person here starts, or nothing. -->
<#function home>
<#return (client.baseUrl)!"">
</#function>
