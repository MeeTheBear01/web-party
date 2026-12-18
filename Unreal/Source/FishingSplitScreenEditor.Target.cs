using UnrealBuildTool;
using System.Collections.Generic;

public class FishingSplitScreenEditorTarget : TargetRules
{
    public FishingSplitScreenEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("FishingSplitScreen");
    }
}
