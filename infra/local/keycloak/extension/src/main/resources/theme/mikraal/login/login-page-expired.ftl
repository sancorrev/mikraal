<#import "template.ftl" as layout>
<#import "ui.ftl" as ui>
<@layout.statement title=msg("pageExpiredTitle") text=msg("pageExpiredText") id="page-expired">
<@ui.buttonLink href=url.loginAction kind="primary" arrow=true>${msg("pageExpiredContinue")}</@ui.buttonLink>
<@ui.buttonLink href=url.loginRestartFlowUrl>${msg("pageExpiredRestart")}</@ui.buttonLink>
</@layout.statement>
