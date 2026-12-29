<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.statement title=msg("errorTitle") text=kcSanitize(message.summary)?no_esc id="error">
<#if !(skipLink??) && ui.home()?has_content><@ui.buttonLink href=ui.home() kind="primary" arrow=true>${msg("backToApplication")}</@ui.buttonLink></#if>
</@layout.statement>
