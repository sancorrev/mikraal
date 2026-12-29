<#import "template.ftl" as layout>
<@layout.emailLayout>
<@layout.title>${msg("verifyTitle")}</@layout.title>
<@layout.text>${msg("verifyText")}</@layout.text>
<#if link?has_content><@layout.button href=link>${msg("verifyButton")}</@layout.button></#if>
<@layout.text>${msg("verifyHelp", linkExpiration)}</@layout.text>
<@layout.small>${msg("verifyNotYou")}</@layout.small>
<#if link?has_content><@layout.address href=link/></#if>
</@layout.emailLayout>
