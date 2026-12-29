<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<#assign on = (actionUri?has_content)?then(actionUri!"", (pageRedirectUri?has_content)?then(pageRedirectUri!"", ui.home()))>
<@layout.statement title=(messageHeader?has_content)?then(msg(messageHeader!""), msg("infoTitle")) text=kcSanitize(message.summary)?no_esc id="info">
<#if !(skipLink??) && on?has_content><@ui.buttonLink href=on kind="primary" arrow=true>${msg(actionUri?has_content?then("proceedWithAction", "backToApplication"))}</@ui.buttonLink></#if>
</@layout.statement>
