<#import "template.ftl" as layout>
<@layout.emailLayout>
<@layout.title>${msg("recoverTitle")}</@layout.title>
<@layout.text>${msg("recoverText")}</@layout.text>
<#if link?has_content><@layout.button href=link>${msg("recoverButton")}</@layout.button></#if>
<@layout.text>${msg("recoverHelp", linkExpiration)}</@layout.text>
<@layout.small>${msg("recoverNotYou")}</@layout.small>
<#if link?has_content><@layout.address href=link/></#if>
</@layout.emailLayout>
